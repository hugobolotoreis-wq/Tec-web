// DADOS GUARDADOS EM FICHEIROS JSON
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PASTA = process.env.DADOS || path.join(__dirname, "..", "dados");
const FICHEIRO_UTILIZADORES = path.join(PASTA, "utilizadores.json");
const FICHEIRO_CLASSIFICACOES = path.join(PASTA, "classificacoes.json");

// Objetos sem protótipo: um nick "constructor" ou "__proto__" é um nick como os outros
function semPrototipo(objeto) {
  return Object.assign(Object.create(null), objeto);
}

function ler(ficheiro) {
  if (!fs.existsSync(ficheiro)) {
    return semPrototipo({});
  }
  return semPrototipo(JSON.parse(fs.readFileSync(ficheiro, "utf8")));
}

function guardar(ficheiro, valor) {
  if (!fs.existsSync(PASTA)) {
    fs.mkdirSync(PASTA);
  }
  fs.writeFile(ficheiro, JSON.stringify(valor), function (erro) {
    if (erro) {
      console.log("Erro a guardar " + ficheiro + ": " + erro.message);
    }
  });
}

// { nick: senha cifrada }
const utilizadores = ler(FICHEIRO_UTILIZADORES);
// { grupo: { nick: { victories, games } } }
const classificacoes = ler(FICHEIRO_CLASSIFICACOES);
for (const grupo in classificacoes) {
  classificacoes[grupo] = semPrototipo(classificacoes[grupo]);
}

function cifrar(nick, password) {
  return crypto.createHash("sha256").update(nick + ":" + password).digest("hex");
}

// Regista o nick, ou confirma a senha se já existir
function registar(nick, password) {
  const cifrada = cifrar(nick, password);
  if (utilizadores[nick] === undefined) {
    utilizadores[nick] = cifrada;
    guardar(FICHEIRO_UTILIZADORES, utilizadores);
    return true;
  }
  return utilizadores[nick] === cifrada;
}

function autenticar(nick, password) {
  return utilizadores[nick] !== undefined && utilizadores[nick] === cifrar(nick, password);
}

function registarJogo(grupo, jogadores, vencedor) {
  if (classificacoes[grupo] === undefined) {
    classificacoes[grupo] = semPrototipo({});
  }
  const tabela = classificacoes[grupo];
  for (let i = 0; i < jogadores.length; i++) {
    const nick = jogadores[i];
    if (tabela[nick] === undefined) {
      tabela[nick] = { victories: 0, games: 0 };
    }
    tabela[nick].games++;
    if (nick === vencedor) {
      tabela[nick].victories++;
    }
  }
  guardar(FICHEIRO_CLASSIFICACOES, classificacoes);
}

// Os 10 melhores do grupo, por ordem decrescente de vitórias
function ranking(grupo) {
  const tabela = classificacoes[grupo];
  const lista = [];
  if (tabela === undefined) {
    return lista;
  }
  for (const nick in tabela) {
    lista.push({ nick: nick, victories: tabela[nick].victories, games: tabela[nick].games });
  }
  lista.sort(function (a, b) {
    return b.victories - a.victories;
  });
  return lista.slice(0, 10);
}

module.exports = { registar, autenticar, registarJogo, ranking };
