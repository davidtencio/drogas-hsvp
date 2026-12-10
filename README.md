# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Babel](https://babeljs.io/) (or [oxc](https://oxc.rs) when used in [rolldown-vite](https://vite.dev/guide/rolldown)) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.

## Acceso de usuarios

Solo entran las cuentas de Google con un documento en `orgData/hsvp/members/{correo en minusculas}`
(Firebase Console → Firestore). Para dar acceso, crear ese documento (puede ir vacio); para quitarlo,
borrarlo. Las reglas de Firestore lo exigen en cada lectura y escritura, y la app cierra la sesion de
quien no este en la lista. Pruebas de las reglas en el emulador:

```
firebase emulators:exec --only auth,firestore --project demo-drogas-read-tests --config firebase.emulators.json "node tests/firestore-access.rules.integration.mjs"
```

Al publicar, las reglas van antes que la app: la app nueva consulta `members`, que las reglas viejas no permiten leer.
