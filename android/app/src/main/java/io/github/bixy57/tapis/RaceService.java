package io.github.bixy57.tapis;

import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.IBinder;
import android.os.PowerManager;
import android.util.Log;

/** Service au premier plan : tant qu'il tourne, Android garde l'appli et sa liaison Bluetooth actives derrière une autre appli. */
public class RaceService extends Service {
    private static final String CHANNEL = "course", STOP = "stop";
    private static final int ID = 1;
    static boolean running;
    private static String text = "";
    private PowerManager.WakeLock awake;

    static void hold(Context c, boolean on, String line) {
        text = line;
        if (on && !running) {
            try { c.startForegroundService(new Intent(c, RaceService.class)); running = true; }
            catch (RuntimeException e) { Log.e("Tapis", "Service refusé", e); } // la page réessaie chaque seconde
        } else if (!on && running) {
            running = false;
            c.stopService(new Intent(c, RaceService.class));
        } else if (on) c.getSystemService(NotificationManager.class).notify(ID, note(c));
    }

    private static Notification note(Context c) {
        PendingIntent open = PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        PendingIntent stop = PendingIntent.getService(c, 1, new Intent(c, RaceService.class).setAction(STOP), PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Builder(c, CHANNEL)
                .setSmallIcon(R.drawable.ic_note).setContentTitle("Course en cours").setContentText(text)
                .setContentIntent(open).setOngoing(true).setOnlyAlertOnce(true).setShowWhen(false)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .addAction(new Notification.Action.Builder(null, "Arrêter le tapis", stop).build())
                .build();
    }

    @SuppressLint("WakelockTimeout") // relâché avec le service, qui s'arrête avec la liaison
    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && STOP.equals(intent.getAction())) {
            App.self.links.stopBelt();
            return START_NOT_STICKY;
        }
        getSystemService(NotificationManager.class).createNotificationChannel(new NotificationChannel(CHANNEL, "Course en cours", NotificationManager.IMPORTANCE_LOW));
        try { startForeground(ID, note(this), ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE); }
        catch (RuntimeException e) { Log.e("Tapis", "Service refusé", e); running = false; stopSelf(); return START_NOT_STICKY; }
        if (awake == null) {
            awake = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "tapis:course");
            awake.acquire();
        }
        return START_NOT_STICKY;
    }

    @Override public void onDestroy() { running = false; if (awake != null) awake.release(); super.onDestroy(); }
    @Override public IBinder onBind(Intent i) { return null; }
}
