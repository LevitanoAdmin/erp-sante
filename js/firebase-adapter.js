/*
 * Adaptador de Firebase (Firestore) - ESQUELETO para la siguiente fase.
 * Aún no se carga en index.html.
 *
 * Cómo funcionará:
 *  - Cada colección del ERP (clientes, productos, inventario, pedidos, finanzas, eventos)
 *    será una colección de Firestore; la configuración irá en el documento config/empresa.
 *  - Al iniciar, se suscribe con onSnapshot a cada colección y vuelca los datos en la
 *    copia local de DB (DB._replaceCollection), así la interfaz se actualiza sola.
 *  - Cada DB.save / DB.remove llama a upsert / remove de este adaptador.
 *
 * Para activarlo:
 *  1. En index.html, antes de js/app.js, agrega los SDK compat de Firebase:
 *     <script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js"></script>
 *     <script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js"></script>
 *     <script src="js/firebase-config.js"></script>
 *     <script src="js/firebase-adapter.js"></script>
 *  2. Llama a FirebaseAdapter.connect() en app.js después de DB.init().
 */
const FirebaseAdapter = {
  db: null,

  connect() {
    if (!window.firebase || !window.FIREBASE_CONFIG) {
      console.warn('Firebase no está configurado; se sigue usando el almacenamiento local.');
      return false;
    }
    firebase.initializeApp(window.FIREBASE_CONFIG);
    this.db = firebase.firestore();
    DB.attachRemote(this);
    DB.COLS.forEach(col => {
      this.db.collection(col).onSnapshot(snap => {
        DB._replaceCollection(col, snap.docs.map(d => ({ id: d.id, ...d.data() })));
      });
    });
    return true;
  },

  upsert(col, obj) {
    if (!this.db) return;
    const { id, ...rest } = obj;
    this.db.collection(col).doc(id).set(rest).catch(e => console.error('Firebase upsert', e));
  },

  remove(col, id) {
    if (!this.db) return;
    this.db.collection(col).doc(id).delete().catch(e => console.error('Firebase remove', e));
  },

  setConfig(cfg) {
    if (!this.db) return;
    this.db.collection('config').doc('empresa').set(cfg).catch(e => console.error('Firebase config', e));
  }
};
