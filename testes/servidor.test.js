// Testes do servidor: node --test (na raiz do projeto)
// Arranca o index.js numa porta e numa pasta de dados temporárias
const test = require("node:test");
const assert = require("node:assert");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");

const PORTA = 9300 + Math.floor(Math.random() * 500);
const BASE = "http://localhost:" + PORTA + "/";
let servidor;

function arrancar() {
  return new Promise(function (resolve, reject) {
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "alquerque-"));
    servidor = spawn("node", ["index.js"], {
      cwd: path.join(__dirname, ".."),
      env: Object.assign({}, process.env, { PORTA: String(PORTA), DADOS: pasta })
    });
    servidor.stdout.on("data", function (texto) {
      if (String(texto).includes("escuta")) {
        resolve();
      }
    });
    servidor.on("exit", function (codigo) {
      reject(new Error("o servidor saiu com o código " + codigo));
    });
  });
}

async function post(funcao, corpo) {
  const resposta = await fetch(BASE + funcao, { method: "POST", body: JSON.stringify(corpo) });
  return { codigo: resposta.status, json: await resposta.json() };
}

// Abre o update e devolve a ligação (para a fechar) e as mensagens recebidas
function abrirUpdate(nick, game) {
  const mensagens = [];
  const pedido = http.get(BASE + "update?nick=" + encodeURIComponent(nick) + "&game=" + encodeURIComponent(game));
  pedido.on("response", function (resposta) {
    resposta.on("data", function (texto) {
      mensagens.push(String(texto));
    });
  });
  pedido.on("error", function () {});
  return { pedido, mensagens };
}

function esperar(ms) {
  return new Promise(function (resolve) {
    setTimeout(resolve, ms);
  });
}

test.before(arrancar);
test.after(function () {
  servidor.removeAllListeners("exit");
  servidor.kill();
});

test("um game com o nome de uma propriedade de Object não derruba o servidor", async function () {
  const nomes = ["constructor", "__proto__", "toString", "hasOwnProperty"];
  for (const nome of nomes) {
    const resposta = await fetch(BASE + "update?nick=a&game=" + nome);
    assert.strictEqual(resposta.status, 400);
    const notify = await post("notify", { nick: "a", password: "a", game: nome, position: { row: 0, column: 0 } });
    assert.ok(notify.codigo === 400 || notify.codigo === 401);
  }
  const vivo = await post("ranking", { group: 11 });
  assert.strictEqual(vivo.codigo, 200);
});

test("nicks com o nome de uma propriedade de Object registam-se como os outros", async function () {
  for (const nick of ["constructor", "toString", "__proto__"]) {
    const registo = await post("register", { nick: nick, password: "senha" });
    assert.strictEqual(registo.codigo, 200, nick + ": " + JSON.stringify(registo.json));
    const outra = await post("register", { nick: nick, password: "outra" });
    assert.strictEqual(outra.codigo, 401, nick);
  }
});

test("leave com game vazio verifica a senha sem criar a conta (o Entrar do cliente)", async function () {
  const desconhecido = await post("leave", { nick: "ninguem", password: "x", game: "" });
  assert.strictEqual(desconhecido.codigo, 401);
  // a conta não foi criada: registar com outra senha funciona
  assert.strictEqual((await post("register", { nick: "ninguem", password: "y" })).codigo, 200);
  const certo = await post("leave", { nick: "ninguem", password: "y", game: "" });
  assert.strictEqual(certo.codigo, 400);
  assert.strictEqual(certo.json.error, "Invalid game reference");
  const errada = await post("leave", { nick: "ninguem", password: "x", game: "" });
  assert.strictEqual(errada.codigo, 401);
});

test("quem fecha a página à espera deixa de estar à espera", async function () {
  await post("register", { nick: "fantasma", password: "f" });
  await post("register", { nick: "vivo", password: "v" });
  const espera = await post("join", { group: 77, nick: "fantasma", password: "f" });
  const ligacao = abrirUpdate("fantasma", espera.json.game);
  await esperar(150);
  ligacao.pedido.destroy();
  await esperar(150);
  const outro = await post("join", { group: 77, nick: "vivo", password: "v" });
  assert.notStrictEqual(outro.json.game, espera.json.game, "emparelhou com quem já tinha saído");
});

test("à espera sem ligação aberta (ainda a abrir o update) continua à espera", async function () {
  await post("register", { nick: "lento", password: "l" });
  await post("register", { nick: "rapido", password: "r" });
  const espera = await post("join", { group: 78, nick: "lento", password: "l" });
  const outro = await post("join", { group: 78, nick: "rapido", password: "r" });
  assert.strictEqual(outro.json.game, espera.json.game);
});

test("o mesmo jogador não fica em dois jogos ao mesmo tempo", async function () {
  await post("register", { nick: "p1", password: "1" });
  await post("register", { nick: "p2", password: "2" });
  await post("register", { nick: "p3", password: "3" });
  const jogo = await post("join", { group: 79, nick: "p1", password: "1" });
  await post("join", { group: 79, nick: "p2", password: "2" });
  // um segundo join (ex.: recarregou a página) devolve o jogo em que já está
  const outra = await post("join", { group: 80, nick: "p1", password: "1" });
  assert.strictEqual(outra.json.game, jogo.json.game, "ficou em dois jogos");
  const p3 = await post("join", { group: 80, nick: "p3", password: "3" });
  assert.notStrictEqual(p3.json.game, jogo.json.game);
  await post("leave", { nick: "p1", password: "1", game: jogo.json.game });
  const depois = await post("join", { group: 80, nick: "p1", password: "1" });
  assert.strictEqual(depois.json.game, p3.json.game, "depois de sair deve poder emparelhar de novo");
});
