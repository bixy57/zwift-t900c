package io.github.bixy57.tapis;

import android.annotation.SuppressLint;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothGatt;
import android.bluetooth.BluetoothGattCallback;
import android.bluetooth.BluetoothGattCharacteristic;
import android.bluetooth.BluetoothGattDescriptor;
import android.bluetooth.BluetoothGattService;
import android.bluetooth.BluetoothProfile;
import android.content.Context;
import android.os.Handler;
import android.os.Looper;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayDeque;
import java.util.UUID;

/** Android n'accepte qu'une opération Bluetooth à la fois : tout passe par une file. Tout s'exécute sur le fil principal. */
@SuppressLint("MissingPermission") // demandée par MainActivity avant toute recherche
@SuppressWarnings("deprecation") // seules méthodes communes à Android 10 et suivants
class GattLink implements Link {
    private static final UUID CCCD = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb");
    private static final long OP_MAX_MS = 3500, CONNECT_MAX_MS = 11000;

    private static class Op {
        final Done done; final java.util.function.BooleanSupplier start;
        Op(Done done, java.util.function.BooleanSupplier start) { this.done = done; this.start = start; }
    }

    private final Context context;
    private final BluetoothDevice device;
    private final Events events;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ArrayDeque<Op> queue = new ArrayDeque<>();
    private final Runnable opTimeout = () -> finish("pas de réponse du Bluetooth");
    private final Runnable connectTimeout = () -> fail("connexion trop longue");
    private Op current;
    private BluetoothGatt gatt;
    private Done connecting;
    private boolean ready;

    GattLink(Context context, BluetoothDevice device, Events events) {
        this.context = context; this.device = device; this.events = events;
    }

    @Override public void connect(Done done) {
        if (ready) { done.done(null, null); return; }
        release();
        connecting = done;
        main.postDelayed(connectTimeout, CONNECT_MAX_MS);
        gatt = device.connectGatt(context, false, new Callback(), BluetoothDevice.TRANSPORT_LE);
        if (gatt == null) fail("Bluetooth indisponible");
    }

    @Override public boolean connected() { return ready; }

    @Override public String services() {
        JSONObject all = new JSONObject();
        if (gatt != null) try {
            for (BluetoothGattService s : gatt.getServices()) {
                JSONObject chars = new JSONObject();
                for (BluetoothGattCharacteristic c : s.getCharacteristics()) chars.put(c.getUuid().toString(), c.getProperties());
                all.put(s.getUuid().toString(), chars);
            }
        } catch (JSONException e) { throw new IllegalStateException(e); }
        return all.toString();
    }

    private BluetoothGattCharacteristic find(String uuid) {
        if (gatt != null) for (BluetoothGattService s : gatt.getServices()) {
            BluetoothGattCharacteristic c = s.getCharacteristic(UUID.fromString(uuid));
            if (c != null) return c;
        }
        return null;
    }

    @Override public void write(String uuid, byte[] value, boolean withResponse, Done done) {
        add(done, () -> {
            BluetoothGattCharacteristic c = find(uuid);
            if (c == null) return false;
            c.setWriteType(withResponse ? BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT : BluetoothGattCharacteristic.WRITE_TYPE_NO_RESPONSE);
            c.setValue(value);
            return gatt.writeCharacteristic(c);
        });
    }

    @Override public void listen(String uuid, Done done) {
        add(done, () -> {
            BluetoothGattCharacteristic c = find(uuid);
            if (c == null || !gatt.setCharacteristicNotification(c, true)) return false;
            BluetoothGattDescriptor d = c.getDescriptor(CCCD);
            if (d == null) return false;
            boolean notify = (c.getProperties() & BluetoothGattCharacteristic.PROPERTY_NOTIFY) != 0;
            d.setValue(notify ? BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE : BluetoothGattDescriptor.ENABLE_INDICATION_VALUE);
            return gatt.writeDescriptor(d);
        });
    }

    private void add(Done done, java.util.function.BooleanSupplier start) {
        if (!ready) { done.done("appareil déconnecté", null); return; }
        queue.add(new Op(done, start));
        next();
    }

    private void next() {
        if (current != null || !ready) return;
        current = queue.poll();
        if (current == null) return;
        main.postDelayed(opTimeout, OP_MAX_MS);
        if (!current.start.getAsBoolean()) finish("opération refusée par le Bluetooth");
    }

    private void finish(String error) {
        main.removeCallbacks(opTimeout);
        Op op = current;
        current = null;
        if (op != null) op.done.done(error, null);
        next();
    }

    private void release() {
        main.removeCallbacks(connectTimeout); main.removeCallbacks(opTimeout);
        ready = false;
        if (gatt != null) { gatt.disconnect(); gatt.close(); gatt = null; }
        ArrayDeque<Op> waiting = new ArrayDeque<>(queue);
        queue.clear();
        if (current != null) { waiting.addFirst(current); current = null; }
        for (Op op : waiting) op.done.done("appareil déconnecté", null);
    }

    private void fail(String error) {
        boolean wasReady = ready;
        release();
        Done c = connecting;
        connecting = null;
        if (c != null) c.done(error, null);
        else if (wasReady) events.lost();
    }

    @Override public void close() { fail("déconnexion demandée"); }

    private class Callback extends BluetoothGattCallback {
        /** Les réponses arrivent sur un autre fil, parfois d'une liaison déjà fermée. */
        private void on(BluetoothGatt g, Runnable r) { main.post(() -> { if (g == gatt) r.run(); }); }

        @Override public void onConnectionStateChange(BluetoothGatt g, int status, int state) {
            on(g, () -> {
                if (state == BluetoothProfile.STATE_CONNECTED && status == BluetoothGatt.GATT_SUCCESS) {
                    if (!gatt.discoverServices()) fail("services introuvables");
                } else if (state == BluetoothProfile.STATE_DISCONNECTED || status != BluetoothGatt.GATT_SUCCESS) fail("liaison coupée (code " + status + ")");
            });
        }
        @Override public void onServicesDiscovered(BluetoothGatt g, int status) {
            on(g, () -> {
                if (status != BluetoothGatt.GATT_SUCCESS) { fail("services illisibles (code " + status + ")"); return; }
                main.removeCallbacks(connectTimeout);
                ready = true;
                Done c = connecting;
                connecting = null;
                if (c != null) c.done(null, null);
            });
        }
        @Override public void onCharacteristicWrite(BluetoothGatt g, BluetoothGattCharacteristic c, int status) {
            on(g, () -> finish(status == BluetoothGatt.GATT_SUCCESS ? null : "écriture refusée (code " + status + ")"));
        }
        @Override public void onDescriptorWrite(BluetoothGatt g, BluetoothGattDescriptor d, int status) {
            on(g, () -> finish(status == BluetoothGatt.GATT_SUCCESS ? null : "abonnement refusé (code " + status + ")"));
        }
        @Override public void onCharacteristicChanged(BluetoothGatt g, BluetoothGattCharacteristic c) {
            byte[] v = c.getValue().clone(); // Android 12 et avant
            on(g, () -> events.data(c.getUuid().toString(), v));
        }
        @Override public void onCharacteristicChanged(BluetoothGatt g, BluetoothGattCharacteristic c, byte[] value) {
            byte[] v = value.clone(); // Android 13 et après
            on(g, () -> events.data(c.getUuid().toString(), v));
        }
    }
}
