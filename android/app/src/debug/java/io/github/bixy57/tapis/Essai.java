package io.github.bixy57.tapis;

import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;

import org.json.JSONObject;

/**
 * Essai automatique dans un émulateur : tapis simulé, course lancée toute seule, état écrit dans le journal.
 * Ce tapis s'arrête s'il ne reçoit rien pendant 5 s : c'est l'hypothèse retenue pour l'arrêt du 26/12/2026.
 */
class Essai {
    private static Sim sim;
    private static boolean on;

    static boolean choose(App app, java.util.function.Consumer<Links.Entry> chosen) {
        if (!on) return false;
        chosen.accept(app.links.add("SIMU", "DOMYOS-SIMU", ev -> sim = new Sim(ev)));
        return true;
    }

    static void start(MainActivity a, App app) {
        if (on || !a.getIntent().getBooleanExtra("simu", false)) return;
        on = true;
        Handler h = new Handler(Looper.getMainLooper());
        h.postDelayed(() -> app.page.js("showFlat(true);loadRoute(generateRoute(10,'rolling'));toggleBLE()"), 15000);
        h.postDelayed(() -> app.page.js("toggleRun();setTreadmillSpeed(12)"), 20000);
        h.postDelayed(new Runnable() {
            @Override public void run() {
                app.page.web.evaluateJavascript("JSON.stringify({vis:document.visibilityState,run:state.running,d:Math.round(state.distanceM),t:Math.round(state.elapsedSec),ble:bleConnected})", v ->
                        Log.i("TapisEssai", "page=" + v + " " + sim));
                h.postDelayed(this, 5000);
            }
        }, 25000);
        // Pour l'essai du filet de sécurité : la page se fige 20 s
        if (a.getIntent().getBooleanExtra("fige", false))
            h.postDelayed(() -> app.page.js("{const f=Date.now()+20000;while(Date.now()<f);}"), 60000);
    }

    private static class Sim implements Link {
        private final Handler main = new Handler(Looper.getMainLooper());
        private final Events events;
        private boolean linked;
        private double speed, incline;
        private long last, start;
        private int frames, starved, inclines, longest;
        private byte[] part;

        Sim(Events e) { events = e; }
        @Override public void connect(Done d) { linked = true; last = start = SystemClock.elapsedRealtime(); main.post(watch); d.done(null, null); }
        @Override public boolean connected() { return linked; }
        @Override public void close() { linked = false; main.removeCallbacks(watch); events.lost(); }
        @Override public void listen(String c, Done d) { d.done(null, null); }
        @Override public String services() {
            try { return new JSONObject().put(Treadmill.SERVICE, new JSONObject().put(Treadmill.NOTIFY, 16).put(Treadmill.WRITE, 12)).toString(); }
            catch (org.json.JSONException e) { throw new IllegalStateException(e); }
        }
        private final Runnable watch = new Runnable() {
            @Override public void run() {
                if (speed > 0 && SystemClock.elapsedRealtime() - last > 5000) { speed = 0; starved++; Log.e("TapisEssai", "TAPIS ARRETE faute de messages"); }
                main.postDelayed(this, 250);
            }
        };
        @Override public void write(String c, byte[] v, boolean r, Done d) {
            long now = SystemClock.elapsedRealtime();
            longest = Math.max(longest, (int) (now - last));
            last = now; frames++;
            if (v.length == 20 && v[0] == (byte) 0xF0) part = v;
            else {
                if (v.length == 3 && part != null && part[1] == (byte) 0xAD && part[4] != (byte) 0xFF && !(part[4] == 0 && part[5] == 5 && part[6] == (byte) 0xFF && part[13] == 0 && part[18] == 1)) {
                    double i = ((part[13] & 255) * 256 + (part[14] & 255)) / 10.0;
                    if (i != incline) inclines++;
                    incline = i;
                    speed = ((part[4] & 255) * 256 + (part[5] & 255)) / 10.0;
                }
                if (v.length == 4 && v[1] == (byte) 0xC8 && v[2] == 0) speed = 0;
                part = null;
                main.postDelayed(this::state, 20);
            }
            d.done(null, null);
        }
        private void state() {
            byte[] a = new byte[20], b = new byte[6];
            int i = 1000 + (int) Math.round(incline * 10);
            a[0] = (byte) 0xF0; a[1] = (byte) 0xBC; a[2] = (byte) (i >> 8); a[3] = (byte) i; a[7] = (byte) Math.round(speed * 10);
            events.data(Treadmill.NOTIFY, a); events.data(Treadmill.NOTIFY, b);
        }
        @Override public String toString() {
            Treadmill t = App.self.links.get("SIMU").treadmill;
            return "tapis=" + speed + "km/h pente=" + incline + " changements=" + inclines + " trames=" + frames + " trou_max=" + longest + "ms arrets=" + starved
                    + " secours=" + (t == null ? 0 : t.rescued) + " service=" + RaceService.running + " depuis=" + (SystemClock.elapsedRealtime() - start) / 1000 + "s";
        }
    }
}
