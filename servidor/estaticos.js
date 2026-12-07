// FICHEIROS ESTÁTICOS DO CLIENTE (HTML, CSS e JS)
const fs = require("fs");
const path = require("path");

const RAIZ = path.join(__dirname, "..");
const TIPOS = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8"
};
// Só se servem estes ficheiros: assim o código do servidor e os dados ficam de fora
const PERMITIDOS = /^\/(index\.html|css\/[a-z]+\.css|js\/[a-z]+\.js)$/;

function servir(caminho, res) {
  if (caminho === "/") {
    caminho = "/index.html";
  }
  if (!PERMITIDOS.test(caminho)) {
    naoEncontrado(res);
    return;
  }
  fs.readFile(path.join(RAIZ, caminho), function (erro, conteudo) {
    if (erro) {
      naoEncontrado(res);
      return;
    }
    res.writeHead(200, { "Content-Type": TIPOS[path.extname(caminho)] });
    res.end(conteudo);
  });
}

function naoEncontrado(res) {
  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "Unknown request" }));
}

module.exports = { servir, naoEncontrado };
