package io.github.bixy57.tapis;

import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;

/**
 * Filet de sécurité, indépendant de la page :
 * - si elle se tait plus de 2 s, le tapis reçoit quand même un message neutre (« noOp »), qui ne change ni vitesse ni pente ;
 * - la touche STOP de la console et celle de la notification arrêtent la bande tout de suite.
 */
class Treadmill {
    static final String SERVICE = "49535343-fe7d-4ae5-8fa9-9fafd205e455";
    static final String NOTIFY = "49535343-1e4d-4bd9-ba61-23c647249616";
    static final String WRITE = "49535343-8841-43f4-a8d4-ecbe34729bb3";
    private static final byte[] NO_OP = { (byte) 0xF0, (byte) 0xAC, (byte) 0x9C };
    private static final byte[] STOP = { (byte) 0xF0, (byte) 0xC8, 0x00, (byte) 0xB8 };
    private static final long SILENCE_MS = 2000;

    private final Handler main = new Handler(Looper.getMainLooper());
    private final Link link;
    private byte[] first;
    private long lastWrite;
    private boolean spoke;
    int rescued;

    Treadmill(Link link) { this.link = link; main.post(watch); }

    private final Runnable watch = new Runnable() {
        @Override public void run() {
            if (spoke && link.connected() && SystemClock.elapsedRealtime() - lastWrite > SILENCE_MS) {
                rescued++;
                send(NO_OP);
            }
            main.postDelayed(this, 500);
        }
    };

    private void send(byte[] frame) {
        lastWrite = SystemClock.elapsedRealtime();
        link.write(WRITE, frame, false, (e, v) -> { if (e != null) Log.w("Tapis", "Écriture : " + e); });
    }

    /** La page vient d'écrire. */
    void pageWrote() { spoke = true; lastWrite = SystemClock.elapsedRealtime(); }

    void stopBelt() { if (link.connected()) send(STOP); }

    /** Trame d'état de 26 octets, souvent reçue en 20 + 6 ; l'octet 22 est la touche de la console. */
    void received(byte[] v) {
        byte[] f = v;
        if (v.length == 6 && first != null) {
            f = new byte[26];
            System.arraycopy(first, 0, f, 0, 20);
            System.arraycopy(v, 0, f, 20, 6);
        }
        first = v.length == 20 && v[0] == (byte) 0xF0 && v[1] == (byte) 0xBC ? v : null;
        if (f.length == 26 && f[0] == (byte) 0xF0 && f[22] == 0x07) stopBelt();
    }

    void dispose() { main.removeCallbacks(watch); }
}
