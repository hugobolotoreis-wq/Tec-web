// Testes do cliente em rede (js/rede.js): carrega os scripts do cliente num contexto vm,
// com o DOM e o fetch substituídos, e simula as mensagens do update
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const SCRIPTS = ["constantes.js", "pecas.js", "tabuleiro.js", "rede.js"];

function carregar(nick) {
  const registo = { pedidos: [], animacoes: [], desenhos: 0 };
  const contexto = vm.createContext({
    console,
    setTimeout: function (f) { f(); return 0; },
    clearTimeout: function () {},
    nomeJogador: nick,
    senhaJogador: "x",
    pedido: function (funcao, dados) {
      registo.pedidos.push({ funcao, dados });
      return Promise.resolve({});
    },
    animarPeca: function (origem, destino) {
      registo.animacoes.push([[origem.linha, origem.coluna], [destino.linha, destino.coluna]]);
    },
    desenharTabuleiro: function () { registo.desenhos++; },
    mostrarVez: function () {},
    mostrarMensagem: function () {},
    EventSource: function () {}
  });
  for (const nome of SCRIPTS) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", nome), "utf8"), contexto, { filename: nome });
  }
  const jogo = vm.runInContext("new OnlineGame()", contexto);
  jogo.jogoId = "g";
  return { jogo, registo };
}

const INICIAL = [
  ["Red", "Red", "Red", "Red", "Red"],
  ["Red", "Red", "Red", "Red", "Red"],
  ["Red", "Red", null, "Blue", "Blue"],
  ["Blue", "Blue", "Blue", "Blue", "Blue"],
  ["Blue", "Blue", "Blue", "Blue", "Blue"]
];
// O azul jogou (3,2) -> (2,2)
const DEPOIS = [
  ["Red", "Red", "Red", "Red", "Red"],
  ["Red", "Red", "Red", "Red", "Red"],
  ["Red", "Red", "Blue", "Blue", "Blue"],
  ["Blue", "Blue", null, "Blue", "Blue"],
  ["Blue", "Blue", "Blue", "Blue", "Blue"]
];
const JOGADORES = { a: "Blue", b: "Red" };
const p = (row, column) => ({ row, column });

function ate(jogo, mensagens) {
  for (const m of mensagens) {
    jogo.receber(Object.assign({ initial: "a", players: JOGADORES }, m));
  }
}

const INICIO = [
  { pieces: INICIAL, turn: "a", selected: [] },
  { pieces: INICIAL, turn: "a", selected: [p(3, 2)], position: p(3, 2) },
  { pieces: DEPOIS, turn: "b", selected: [p(3, 2), p(2, 2)], position: p(2, 2) }
];

test("o movimento simples do adversário desliza da origem para o destino", function () {
  const { jogo, registo } = carregar("b");
  ate(jogo, INICIO);
  assert.deepStrictEqual(registo.animacoes, [[[3, 2], [2, 2]]]);
});

test("cada salto de uma captura desliza e a peça fica desenhada no destino", function () {
  const { jogo, registo } = carregar("b");
  ate(jogo, INICIO.concat([
    { pieces: DEPOIS, turn: "b", selected: [p(1, 2)], position: p(1, 2) },
    { pieces: DEPOIS, turn: "b", selected: [p(1, 2), p(3, 2)], position: p(3, 2) }
  ]));
  assert.deepStrictEqual(registo.animacoes[1], [[1, 2], [3, 2]]);
  assert.strictEqual(jogo.tabuleiro.obterPeca({ linha: 3, coluna: 2 }).cor, "vermelha");
  assert.strictEqual(jogo.tabuleiro.obterPeca({ linha: 1, coluna: 2 }), null);
  assert.strictEqual(jogo.tabuleiro.obterPeca({ linha: 2, coluna: 2 }).capturada, true);
});

test("uma captura sem mais saltos termina sozinha (o cliente repete a última casa)", function () {
  const { jogo, registo } = carregar("b");
  ate(jogo, INICIO.concat([
    { pieces: DEPOIS, turn: "b", selected: [p(1, 2)], position: p(1, 2) },
    { pieces: DEPOIS, turn: "b", selected: [p(1, 2), p(3, 2)], position: p(3, 2) }
  ]));
  const notifies = registo.pedidos.filter(x => x.funcao === "notify");
  assert.strictEqual(notifies.length, 1);
  // o objeto vem do contexto vm (outro realm): compara-se o JSON
  assert.strictEqual(JSON.stringify(notifies[0].dados.position), JSON.stringify(p(3, 2)));
});

test("a captura do adversário sem mais saltos não manda nada em nome dele", function () {
  const { jogo, registo } = carregar("a");
  ate(jogo, INICIO.concat([
    { pieces: DEPOIS, turn: "b", selected: [p(1, 2)], position: p(1, 2) },
    { pieces: DEPOIS, turn: "b", selected: [p(1, 2), p(3, 2)], position: p(3, 2) }
  ]));
  assert.strictEqual(registo.pedidos.length, 0);
});

test("durante uma animação os cliques são ignorados", function () {
  const { jogo, registo } = carregar("b");
  ate(jogo, INICIO);
  jogo.aAnimar = true;
  jogo.cliqueCasa(1, 2);
  assert.strictEqual(registo.pedidos.length, 0);
});

// marcarDestaquesRede (interface.js) com o jogo deste contexto: as classes de cada casa
function classesDaCasa(jogo, linha, coluna) {
  const contexto = vm.createContext({ jogo, nomeJogador: "a", COR_HUMANO: "azul", contemPosicao: function (l, p) { return l.some(x => x.igual(p)); } });
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", "interface.js"), "utf8"), contexto);
  const classes = [];
  const circulo = { classList: { add: function (c) { classes.push(c); } } };
  const pos = { linha, coluna, igual: function (o) { return o.linha === linha && o.coluna === coluna; } };
  contexto.marcarDestaquesRede(circulo, pos);
  return classes;
}

test("depois de um movimento, a casa vazia de onde a peça saiu não fica marcada", function () {
  const { jogo } = carregar("a");
  ate(jogo, INICIO);
  assert.deepStrictEqual(classesDaCasa(jogo, 3, 2), []);
});

test("depois de uma captura, o tracejado da jogada continua visível (como contra o computador)", function () {
  const { jogo } = carregar("a");
  const DEPOIS_CAPTURA = DEPOIS.map(l => l.slice());
  DEPOIS_CAPTURA[1][2] = null; DEPOIS_CAPTURA[2][2] = null; DEPOIS_CAPTURA[3][2] = "Red";
  ate(jogo, INICIO.concat([
    { pieces: DEPOIS, turn: "b", selected: [p(1, 2)], position: p(1, 2) },
    { pieces: DEPOIS, turn: "b", selected: [p(1, 2), p(3, 2)], position: p(3, 2) },
    { pieces: DEPOIS_CAPTURA, turn: "a", selected: [], position: p(3, 2) }
  ]));
  assert.strictEqual(JSON.stringify(jogo.caminhoParaDesenhar().map(x => [x.linha, x.coluna])), "[[1,2],[3,2]]");
});
