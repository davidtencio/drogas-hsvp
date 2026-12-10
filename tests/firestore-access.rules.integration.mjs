// Prueba de la lista de acceso de las reglas de Firestore contra el emulador.
// Ejecutar con:
// firebase emulators:exec --only auth,firestore --project demo-drogas-read-tests --config firebase.emulators.json "node tests/firestore-access.rules.integration.mjs"
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase/app';
import {
  getAuth, connectAuthEmulator, signInAnonymously, signInWithCredential,
  createUserWithEmailAndPassword, GoogleAuthProvider,
} from 'firebase/auth';
import {
  getFirestore, connectFirestoreEmulator, doc, getDoc, getDocs, setDoc, deleteDoc,
  collection, terminate,
} from 'firebase/firestore';

// Nunca contra produccion.
const PROJECT = 'demo-drogas-read-tests';
assert.equal(process.env.GCLOUD_PROJECT, PROJECT);
assert.match(process.env.FIRESTORE_EMULATOR_HOST || '', /^(127\.0\.0\.1|localhost):8088$/);

const ORG = `org-${Date.now()}`;
const BASE = `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/${PROJECT}/databases/(default)/documents`;

// Escribe saltandose las reglas (token "owner" del emulador), como lo haria la consola.
async function adminSet(path, fields) {
  const body = { fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, typeof v === 'number' ? { integerValue: String(v) } : { stringValue: String(v) }])) };
  const res = await fetch(`${BASE}/${path}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  assert.ok(res.ok, `adminSet ${path}: ${res.status} ${await res.text()}`);
}

const apps = [];
async function client(signIn) {
  const app = initializeApp({ projectId: PROJECT, apiKey: 'demo-key' }, `c${apps.length}`);
  apps.push(app);
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9098', { disableWarnings: true });
  const db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', 8088);
  await signIn(auth);
  return db;
}
const google = (sub, email) => (auth) => signInWithCredential(
  auth, GoogleAuthProvider.credential(JSON.stringify({ sub, email, email_verified: true })),
);

const denied = async (promise, label) => {
  await assert.rejects(promise, (e) => e.code === 'permission-denied', `${label} deberia ser rechazado`);
};

let failures = 0;
async function check(label, fn) {
  try { await fn(); console.log(`ok   ${label}`); } catch (e) { failures++; console.log(`FAIL ${label}\n     ${e.message}`); }
}

try {
  await adminSet(`orgData/${ORG}/members/farmacia@example.com`, { addedAt: 1 });
  // Autorizado pero todavia sin cuenta: alguien podria registrarlo con contrasena.
  await adminSet(`orgData/${ORG}/members/turno@example.com`, { addedAt: 1 });
  await adminSet(`orgData/${ORG}/transactions/old`, { id: 'old', medId: 'm1', amount: 5, createdAt: 100 });
  await adminSet(`orgData/${ORG}/closureLocks/m1`, { cutoff: 200 });

  // El correo llega con mayusculas desde Google: debe coincidir igual.
  const member = await client(google('member-1', 'Farmacia@Example.com'));
  const outsider = await client(google('outsider-1', 'intruso@example.com'));
  const anon = await client((auth) => signInAnonymously(auth));
  // Cuenta con contrasena que usa un correo de la lista pero sin verificar.
  const impostor = await client((auth) => createUserWithEmailAndPassword(auth, 'turno@example.com', 'secreto123'));

  await check('miembro lee transacciones', async () => {
    const snap = await getDocs(collection(member, `orgData/${ORG}/transactions`));
    assert.equal(snap.size, 1);
  });
  await check('miembro crea un movimiento', () => setDoc(doc(member, `orgData/${ORG}/transactions/new`), { id: 'new', medId: 'm1', amount: 1, createdAt: 300 }));
  await check('miembro lee y escribe el documento raiz', async () => {
    await setDoc(doc(member, `orgData/${ORG}`), { maxRecords: 10 }, { merge: true });
    await getDoc(doc(member, `orgData/${ORG}`));
  });
  await check('miembro lee su propia entrada', async () => {
    assert.equal((await getDoc(doc(member, `orgData/${ORG}/members/farmacia@example.com`))).exists(), true);
  });
  await check('miembro no puede agregarse ni agregar a otros', async () => {
    await denied(setDoc(doc(member, `orgData/${ORG}/members/intruso@example.com`), { x: 1 }), 'alta de miembro');
    await denied(deleteDoc(doc(member, `orgData/${ORG}/members/farmacia@example.com`)), 'baja de miembro');
  });
  await check('el cierre sigue congelando para un miembro', async () => {
    await denied(setDoc(doc(member, `orgData/${ORG}/transactions/old`), { amount: 99 }, { merge: true }), 'editar movimiento congelado');
    await denied(deleteDoc(doc(member, `orgData/${ORG}/transactions/old`)), 'borrar movimiento congelado');
  });

  await check('ajeno puede ver que no esta en la lista', async () => {
    assert.equal((await getDoc(doc(outsider, `orgData/${ORG}/members/intruso@example.com`))).exists(), false);
  });
  for (const [name, db] of [['ajeno', outsider], ['anonimo', anon], ['correo sin verificar', impostor]]) {
    await check(`${name} no lee ni escribe datos`, async () => {
      await denied(getDocs(collection(db, `orgData/${ORG}/transactions`)), 'leer transacciones');
      await denied(getDoc(doc(db, `orgData/${ORG}`)), 'leer documento raiz');
      await denied(setDoc(doc(db, `orgData/${ORG}/transactions/x`), { id: 'x', medId: 'm1', createdAt: 400 }), 'crear movimiento');
      await denied(getDocs(collection(db, `orgData/${ORG}/bitacora`)), 'leer bitacora');
      await denied(getDoc(doc(db, `orgData/${ORG}/members/farmacia@example.com`)), 'leer entrada ajena');
      await denied(setDoc(doc(db, `orgData/${ORG}/members/farmacia@example.com`), { x: 1 }), 'escribir lista');
    });
  }
} finally {
  await Promise.all(apps.map(async (app) => { await terminate(getFirestore(app)); await deleteApp(app); }));
}

if (failures) { console.log(`\n${failures} prueba(s) fallaron`); process.exit(1); }
console.log('\nTodas las pruebas de acceso pasaron');
process.exit(0);
