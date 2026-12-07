// SERVIDOR DO ALQUERQUE
const http = require("http");
const pedidos = require("./servidor/pedidos");
const estaticos = require("./servidor/estaticos");

const GRUPO = 11;
const PORTA = Number(process.env.PORTA) || 8100 + GRUPO;  // PORTA=9000 node index.js para testar

// No twserver o servidor também é chamado com o prefixo /grupoXX
function tirarPrefixo(caminho) {
  if (!caminho.startsWith("/grupo")) {
    return caminho;
  }
  const barra = caminho.indexOf("/", 1);
  if (barra === -1) {
    return "/";
  }
  return caminho.substring(barra);
}

function lerCorpo(req, depois) {
  let corpo = "";
  req.on("data", function (bocado) {
    corpo += bocado;
  });
  req.on("end", function () {
    depois(corpo);
  });
}

function processar(req, res) {
  const endereco = new URL(req.url, "http://localhost");
  const caminho = tirarPrefixo(endereco.pathname);
  const funcao = caminho.substring(1);

  if (req.method === "OPTIONS") {
    res.writeHead(200, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST",
      "Access-Control-Allow-Headers": "Content-Type"
    });
    res.end();
  } else if (req.method === "GET" && funcao === "update") {
    pedidos.update(endereco.searchParams, res);
  } else if (req.method === "POST" && pedidos.funcoes.hasOwnProperty(funcao)) {
    lerCorpo(req, function (corpo) {
      let pedido;
      try {
        pedido = JSON.parse(corpo);
      } catch (erro) {
        pedidos.responder(res, 400, { error: "Invalid JSON" });
        return;
      }
      if (typeof pedido !== "object" || pedido === null) {
        pedidos.responder(res, 400, { error: "Request must be a JSON object" });
        return;
      }
      try {
        pedidos.funcoes[funcao](pedido, res);
      } catch (erro) {
        console.log("Erro em " + funcao + ": " + erro.message);
        pedidos.responder(res, 500, { error: "Internal server error" });
      }
    });
  } else if (req.method === "GET") {
    estaticos.servir(caminho, res);
  } else {
    estaticos.naoEncontrado(res);
  }
}

// Um erro inesperado num pedido responde 500 em vez de parar o servidor (e os jogos de todos)
function processarComSeguranca(req, res) {
  try {
    processar(req, res);
  } catch (erro) {
    console.log("Erro a processar " + req.url + ": " + erro.message);
    if (!res.headersSent) {
      pedidos.responder(res, 500, { error: "Internal server error" });
    }
  }
}

http.createServer(processarComSeguranca).listen(PORTA, function () {
  console.log("Servidor à escuta na porta " + PORTA);
});
