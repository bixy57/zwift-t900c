package io.github.bixy57.tapis;

/** Une liaison avec un appareil : le vrai Bluetooth (GattLink) ou, dans la version d'essai, un tapis simulé. */
interface Link {
    interface Done { void done(String error, String value); }
    interface Events { void data(String characteristic, byte[] value); void lost(); }

    void connect(Done done);
    /** JSON : { service: { caractéristique: propriétés } } */
    String services();
    void write(String characteristic, byte[] value, boolean withResponse, Done done);
    void listen(String characteristic, Done done);
    void close();
    boolean connected();
}
