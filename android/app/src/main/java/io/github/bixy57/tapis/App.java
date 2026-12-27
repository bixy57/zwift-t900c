package io.github.bixy57.tapis;

import android.app.Application;

public class App extends Application {
    static App self;
    /** La page et les liaisons Bluetooth vivent ici : elles survivent à la fermeture de l'écran de l'appli. */
    Page page;
    final Links links = new Links(this);

    @Override public void onCreate() { super.onCreate(); self = this; }
}
