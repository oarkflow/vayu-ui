# SSR + islands + resumable actions + server functions

Run: `node src/server.mjs` then open http://localhost:3210/
Static HTML ships zero JS; the counter island hydrates when visible;
the resumable button loads its handler chunk only on click;
`POST /__vayu/fn/add` is a server function. Test: `./test.sh`
