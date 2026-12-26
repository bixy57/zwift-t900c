package io.github.bixy57.tapis;

import java.util.LinkedHashMap;
import java.util.Map;

/** Appareils choisis (tapis, ceinture cardio), par identifiant. */
class Links {
    static class Entry { String id, name; Link link; Treadmill treadmill; }

    private final App app;
    private final Map<String, Entry> all = new LinkedHashMap<>();
    Links(App app) { this.app = app; }

    Entry add(String id, String name, java.util.function.Function<Link.Events, Link> make) {
        Entry known = all.get(id);
        if (known != null) return known;
        Entry e = new Entry();
        e.id = id; e.name = name;
        e.link = make.apply(new Link.Events() {
            @Override public void data(String c, byte[] v) {
                if (e.treadmill != null && Treadmill.NOTIFY.equals(c)) e.treadmill.received(v);
                if (app.page != null) app.page.data(id, c, v);
            }
            @Override public void lost() { if (app.page != null) app.page.lost(id); }
        });
        all.put(id, e);
        return e;
    }

    Entry get(String id) { return all.get(id); }

    /** Le tapis encore relié, si la page a dû être rechargée. */
    Entry linkedTreadmill() {
        for (Entry e : all.values()) if (e.treadmill != null && e.link.connected()) return e;
        return null;
    }

    void stopBelt() { Entry e = linkedTreadmill(); if (e != null) e.treadmill.stopBelt(); }
}
