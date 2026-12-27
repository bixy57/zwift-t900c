package io.github.bixy57.tapis;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.content.MutableContextWrapper;
import android.content.pm.ApplicationInfo;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.speech.tts.TextToSpeech;
import android.util.Base64;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/** La page de l'appli (index.html, embarquée) et son pont vers Android. Le côté JavaScript est dans assets/pont.js. */
class Page {
    // Même adresse que le site : les services de cartes et l'écran PC se comportent pareil. Les fichiers viennent de l'appli.
    static final String HOST = "bixy57.github.io", ROOT = "/zwift-t900c/", HOME = "https://" + HOST + ROOT + "index.html";
    private static final Map<String, String> TYPES = new HashMap<>();
    static {
        String[] t = { "html", "text/html", "js", "text/javascript", "mjs", "text/javascript", "css", "text/css", "json", "application/json",
                "webmanifest", "application/manifest+json", "webp", "image/webp", "png", "image/png" };
        for (int i = 0; i < t.length; i += 2) TYPES.put(t[i], t[i + 1]);
    }

    final App app;
    final MutableContextWrapper context;
    final Handler main = new Handler(Looper.getMainLooper());
    WebView web;
    private MainActivity activity;
    private TextToSpeech voice;
    private boolean voiceReady;
    private boolean keepScreen;

    Page(App app) {
        this.app = app;
        context = new MutableContextWrapper(app);
        voice = new TextToSpeech(app, status -> {
            if (status != TextToSpeech.SUCCESS) return;
            voice.setLanguage(Locale.FRANCE);
            // Aucune demande de « focus » audio : la voix se superpose à Netflix sans le mettre en pause
            voice.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
            voiceReady = true;
        });
        create();
    }

    void attach(MainActivity a, ViewGroup into) {
        activity = a;
        context.setBaseContext(a);
        if (web.getParent() != null) ((ViewGroup) web.getParent()).removeView(web);
        into.addView(web, new ViewGroup.LayoutParams(-1, -1));
        a.keepScreen(keepScreen);
    }

    void detach(Activity a) {
        if (activity != a) return;
        activity = null;
        if (web.getParent() != null) ((ViewGroup) web.getParent()).removeView(web);
        context.setBaseContext(app);
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void create() {
        web = new WebView(context);
        web.setBackgroundColor(Color.rgb(11, 17, 32));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        // Le moteur de la page garde sa priorité même quand elle n'est pas visible
        web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
        WebView.setWebContentsDebuggingEnabled((app.getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);
        web.addJavascriptInterface(new Bridge(), "T900Natif");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        web.loadUrl(HOME);
    }

    void js(String code) { web.evaluateJavascript(code, null); }

    void data(String id, String c, byte[] v) { js("T900App.data('" + id + "','" + c + "','" + Base64.encodeToString(v, Base64.NO_WRAP) + "')"); }
    void lost(String id) { js("T900App.lost('" + id + "')"); }
    void reply(int call, String error, String value) {
        js("T900App.reply(" + call + "," + (error == null ? "null" : JSONObject.quote(error)) + "," + (value == null ? "null" : JSONObject.quote(value)) + ")");
    }

    private WebResourceResponse asset(String path) {
        try (InputStream in = app.getAssets().open(path.isEmpty() ? "www/index.html" : "www/" + path)) {
            byte[] body = readAll(in);
            if (path.isEmpty() || path.equals("index.html")) {
                try (InputStream p = app.getAssets().open("pont.js")) {
                    String html = new String(body, StandardCharsets.UTF_8), bridge = new String(readAll(p), StandardCharsets.UTF_8);
                    body = html.replaceFirst("<head>", java.util.regex.Matcher.quoteReplacement("<head><script>" + bridge + "</script>")).getBytes(StandardCharsets.UTF_8);
                }
            }
            String type = TYPES.get(path.isEmpty() ? "html" : path.substring(path.lastIndexOf('.') + 1));
            return new WebResourceResponse(type == null ? "application/octet-stream" : type, "utf-8", 200, "OK", new HashMap<>(), new ByteArrayInputStream(body));
        } catch (IOException e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new HashMap<>(), new ByteArrayInputStream(new byte[0]));
        }
    }
    private static byte[] readAll(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] b = new byte[65536];
        for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n);
        return out.toByteArray();
    }

    private class Client extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (!HOST.equals(u.getHost()) || u.getPath() == null || !u.getPath().startsWith(ROOT)) return null;
            return asset(u.getPath().substring(ROOT.length()));
        }
        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (HOST.equals(u.getHost()) && u.getPath() != null && u.getPath().startsWith(ROOT)) return false;
            if (activity != null) try { activity.startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (RuntimeException e) { Log.w("Tapis", e); }
            return true; // seule la page de l'appli a accès au Bluetooth
        }
        /** Le moteur de la page est tombé : on la recharge. Treadmill garde le dialogue avec le tapis pendant ce temps. */
        @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            Log.e("Tapis", "Page perdue, rechargement");
            ViewGroup parent = (ViewGroup) v.getParent();
            if (parent != null) parent.removeView(v);
            v.destroy();
            create();
            if (parent != null) parent.addView(web, new ViewGroup.LayoutParams(-1, -1));
            return true;
        }
    }

    private class Chrome extends WebChromeClient {
        @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> back, FileChooserParams p) {
            return activity != null && activity.chooseFiles(back);
        }
        @Override public void onShowCustomView(View v, CustomViewCallback back) { if (activity != null) activity.fullscreen(v, back); else back.onCustomViewHidden(); }
        @Override public void onHideCustomView() { if (activity != null) activity.fullscreen(null, null); }
        @Override public boolean onConsoleMessage(ConsoleMessage m) { Log.i("TapisPage", m.message()); return true; }
    }

    /** Appelé par pont.js, sur un autre fil : tout repasse par le fil principal. */
    private class Bridge {
        private void ui(Runnable r) { main.post(r); }
        private void with(int call, String id, java.util.function.Consumer<Links.Entry> f) {
            ui(() -> { Links.Entry e = app.links.get(id); if (e == null) reply(call, "appareil inconnu", null); else f.accept(e); });
        }

        @JavascriptInterface public void choose(int call, String options) {
            ui(() -> {
                if (activity == null) { reply(call, "cancelled: appli en arrière-plan", null); return; }
                try { activity.choose(new JSONObject(options), (error, value) -> reply(call, error, value)); }
                catch (JSONException e) { reply(call, e.getMessage(), null); }
            });
        }
        @JavascriptInterface public void connect(int call, String id) {
            with(call, id, e -> e.link.connect((error, value) -> {
                if (error == null && e.treadmill == null && e.link.services().contains(Treadmill.SERVICE)) e.treadmill = new Treadmill(e.link);
                reply(call, error, error == null ? e.link.services() : null);
            }));
        }
        @JavascriptInterface public void write(int call, String id, String c, String data, boolean withResponse) {
            with(call, id, e -> {
                if (e.treadmill != null) e.treadmill.pageWrote();
                e.link.write(c, Base64.decode(data, Base64.DEFAULT), withResponse, (error, value) -> reply(call, error, value));
            });
        }
        @JavascriptInterface public void listen(int call, String id, String c) { with(call, id, e -> e.link.listen(c, (error, value) -> reply(call, error, value))); }
        @JavascriptInterface public void disconnect(String id) { ui(() -> { Links.Entry e = app.links.get(id); if (e != null) e.link.close(); }); }
        /** Tapis resté relié pendant un rechargement de la page : { id, name }, ou vide. */
        @JavascriptInterface public String linked() {
            java.util.concurrent.FutureTask<String> t = new java.util.concurrent.FutureTask<>(() -> {
                Links.Entry e = app.links.linkedTreadmill();
                return e == null ? "" : new JSONObject().put("id", e.id).put("name", e.name).toString();
            });
            ui(t);
            try { return t.get(2, java.util.concurrent.TimeUnit.SECONDS); } catch (Exception e) { return ""; }
        }
        @JavascriptInterface public void hold(boolean on, String line) { ui(() -> RaceService.hold(app, on, line)); }
        @JavascriptInterface public void keepScreen(boolean on) { ui(() -> { keepScreen = on; if (activity != null) activity.keepScreen(on); }); }
        @JavascriptInterface public void say(String text, boolean now) {
            ui(() -> { if (voiceReady) voice.speak(text, now ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD, null, "coach"); });
        }
        @JavascriptInterface public void hush() { ui(() -> { if (voiceReady) voice.stop(); }); }
        @JavascriptInterface public void save(String name, String type, String data) {
            String done;
            try {
                ContentValues v = new ContentValues();
                v.put(MediaStore.Downloads.DISPLAY_NAME, name.replaceAll("[\\\\/:*?\"<>|]", "_"));
                v.put(MediaStore.Downloads.MIME_TYPE, type.isEmpty() ? "application/octet-stream" : type);
                v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                Uri u = app.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                if (u == null) throw new IOException("stockage indisponible");
                try (OutputStream out = app.getContentResolver().openOutputStream(u)) { out.write(Base64.decode(data, Base64.DEFAULT)); }
                done = "Fichier enregistré dans Téléchargements";
            } catch (IOException | RuntimeException e) { done = "Enregistrement impossible : " + e.getMessage(); }
            String shown = done;
            ui(() -> Toast.makeText(app, shown, Toast.LENGTH_LONG).show());
        }
    }
}
