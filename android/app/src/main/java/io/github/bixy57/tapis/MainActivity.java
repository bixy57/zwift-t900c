package io.github.bixy57.tapis;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.le.BluetoothLeScanner;
import android.bluetooth.le.ScanCallback;
import android.bluetooth.le.ScanResult;
import android.bluetooth.le.ScanSettings;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.ParcelUuid;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.widget.ArrayAdapter;
import android.widget.FrameLayout;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

public class MainActivity extends Activity {
    private static final int ASK_BLUETOOTH = 1, ASK_NOTE = 2, FILES = 3;
    private App app;
    private FrameLayout root;
    private View full;
    private WebChromeClient.CustomViewCallback fullBack;
    private ValueCallback<Uri[]> filesBack;
    private Runnable whenAllowed;
    private Link.Done choosing;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        app = (App) getApplication();
        root = new FrameLayout(this);
        setContentView(root);
        if (app.page == null) app.page = new Page(app);
        app.page.attach(this, root);
        Essai.start(this, app); // tapis simulé : ne fait rien dans la version à installer
    }

    // La page n'est jamais mise en pause : la course continue quand une autre appli passe devant.
    @Override protected void onDestroy() {
        cancelChoice();
        if (filesBack != null) { filesBack.onReceiveValue(null); filesBack = null; }
        app.page.detach(this);
        super.onDestroy();
    }

    @SuppressWarnings("deprecation") // la touche Retour quitte l'écran sans fermer la course
    @Override public void onBackPressed() { if (full != null) fullscreen(null, null); else moveTaskToBack(true); }

    void keepScreen(boolean on) {
        if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    @SuppressWarnings("deprecation")
    void fullscreen(View v, WebChromeClient.CustomViewCallback back) {
        if (full != null) { root.removeView(full); full = null; WebChromeClient.CustomViewCallback b = fullBack; fullBack = null; if (b != null) b.onCustomViewHidden(); }
        if (v != null) { full = v; fullBack = back; root.addView(v, new ViewGroup.LayoutParams(-1, -1)); }
        getWindow().getDecorView().setSystemUiVisibility(v == null ? 0 : View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
    }

    /* ---------- Fichiers GPX ---------- */
    boolean chooseFiles(ValueCallback<Uri[]> back) {
        if (filesBack != null) filesBack.onReceiveValue(null);
        filesBack = back;
        Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        try { startActivityForResult(i, FILES); return true; }
        catch (RuntimeException e) { filesBack = null; return false; }
    }
    @Override protected void onActivityResult(int request, int result, Intent d) {
        if (request != FILES || filesBack == null) return;
        List<Uri> list = new ArrayList<>();
        if (result == RESULT_OK && d != null) {
            ClipData c = d.getClipData();
            if (c != null) for (int i = 0; i < c.getItemCount(); i++) list.add(c.getItemAt(i).getUri());
            else if (d.getData() != null) list.add(d.getData());
        }
        filesBack.onReceiveValue(list.isEmpty() ? null : list.toArray(new Uri[0]));
        filesBack = null;
    }

    /* ---------- Choix d'un appareil Bluetooth ---------- */
    private boolean allowed(String p) { return checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED; }

    void choose(JSONObject options, Link.Done done) {
        cancelChoice();
        choosing = done;
        if (Essai.choose(app, this::chosen)) return;
        whenAllowed = () -> scan(options);
        String[] need = Build.VERSION.SDK_INT >= 31
                ? new String[] { Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT }
                : new String[] { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION };
        if (allowed(need[0]) && allowed(need[1])) askNote();
        else requestPermissions(need, ASK_BLUETOOTH);
    }
    /** La notification porte le bouton d'arrêt ; refusée, la course continue quand même. */
    private void askNote() {
        if (Build.VERSION.SDK_INT >= 33 && !allowed(Manifest.permission.POST_NOTIFICATIONS)) requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, ASK_NOTE);
        else goOn();
    }
    private void goOn() { Runnable r = whenAllowed; whenAllowed = null; if (r != null) r.run(); }

    @Override public void onRequestPermissionsResult(int request, String[] names, int[] results) {
        if (request == ASK_NOTE) { goOn(); return; }
        if (request != ASK_BLUETOOTH) return;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) askNote();
        else { whenAllowed = null; end("Autorisez « Appareils à proximité » pour cette appli dans les réglages d’Android.", null); }
    }

    private void end(String error, String value) { Link.Done d = choosing; choosing = null; if (d != null) d.done(error, value); }
    private void cancelChoice() { end("cancelled", null); }
    private void chosen(Links.Entry e) {
        try { end(null, new JSONObject().put("id", e.id).put("name", e.name).toString()); }
        catch (JSONException x) { end(x.getMessage(), null); }
    }

    private static boolean matches(JSONObject options, String name, List<ParcelUuid> uuids) {
        JSONArray filters = options.optJSONArray("filters");
        if (filters == null) return true;
        for (int i = 0; i < filters.length(); i++) {
            JSONObject f = filters.optJSONObject(i);
            String prefix = f.optString("namePrefix");
            if (!prefix.isEmpty() && name != null && name.startsWith(prefix)) return true;
            JSONArray s = f.optJSONArray("services");
            if (s != null && uuids != null) for (ParcelUuid u : uuids) if (s.toString().contains(u.toString())) return true;
        }
        return false;
    }

    @SuppressLint("MissingPermission")
    private void scan(JSONObject options) {
        BluetoothAdapter adapter = getSystemService(BluetoothManager.class).getAdapter();
        BluetoothLeScanner scanner = adapter == null || !adapter.isEnabled() ? null : adapter.getBluetoothLeScanner();
        if (scanner == null) { end("Le Bluetooth du téléphone est éteint.", null); return; }
        List<BluetoothDevice> found = new ArrayList<>();
        List<String> names = new ArrayList<>();
        ArrayAdapter<String> rows = new ArrayAdapter<>(this, android.R.layout.simple_list_item_1, names);
        ScanCallback cb = new ScanCallback() {
            @Override public void onScanResult(int type, ScanResult r) {
                String name = r.getScanRecord() == null ? null : r.getScanRecord().getDeviceName();
                if (name == null) name = r.getDevice().getName();
                if (found.contains(r.getDevice()) || !matches(options, name, r.getScanRecord() == null ? null : r.getScanRecord().getServiceUuids())) return;
                found.add(r.getDevice());
                rows.add(name == null ? r.getDevice().getAddress() : name);
            }
            @Override public void onScanFailed(int code) { rows.add("Recherche impossible (code " + code + ")"); }
        };
        AlertDialog box = new AlertDialog.Builder(this).setTitle("Recherche en cours… Touchez votre appareil")
                .setAdapter(rows, (d, i) -> {
                    if (i >= found.size()) return;
                    BluetoothDevice dev = found.get(i);
                    chosen(app.links.add(dev.getAddress(), names.get(i), ev -> new GattLink(app, dev, ev)));
                })
                .setNegativeButton("Annuler", null).create();
        box.setOnDismissListener(d -> { try { scanner.stopScan(cb); } catch (RuntimeException e) { /* Bluetooth éteint entre-temps */ } cancelChoice(); });
        box.show();
        scanner.startScan(null, new ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build(), cb);
    }
}
