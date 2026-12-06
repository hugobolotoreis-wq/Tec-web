// INTERFACE
function centro(indice) {
  return MARGEM + indice * ESPACO;
}


// O tabuleiro (linhas e última jogada) é desenhado num canvas por baixo das peças
function desenharLinhas() {
  const canvas = document.getElementById("linhas");
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "#a5d6b4";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  for (let i = 0; i < TAMANHO; i++) {
    tracar(ctx, i, 0, i, TAMANHO - 1);
    tracar(ctx, 0, i, TAMANHO - 1, i);
  }
  tracar(ctx, 0, 0, 4, 4);
  tracar(ctx, 0, 4, 4, 0);
  tracar(ctx, 0, 2, 2, 4);
  tracar(ctx, 2, 4, 4, 2);
  tracar(ctx, 4, 2, 2, 0);
  tracar(ctx, 2, 0, 0, 2);
  desenharCaminho(ctx, jogo.caminhoParaDesenhar());
}

function tracar(ctx, linha1, coluna1, linha2, coluna2) {
  ctx.beginPath();
  ctx.moveTo(centro(coluna1), centro(linha1));
  ctx.lineTo(centro(coluna2), centro(linha2));
  ctx.stroke();
}

function desenharCaminho(ctx, caminho) {
  if (caminho.length < 2) {
    return;
  }
  ctx.save();
  ctx.strokeStyle = "rgba(241, 196, 15, 0.9)";
  ctx.lineWidth = 7;
  ctx.setLineDash([12, 8]);
  ctx.beginPath();
  ctx.moveTo(centro(caminho[0].coluna), centro(caminho[0].linha));
  for (let i = 1; i < caminho.length; i++) {
    ctx.lineTo(centro(caminho[i].coluna), centro(caminho[i].linha));
  }
  ctx.stroke();
  ctx.fillStyle = "rgba(241, 196, 15, 0.9)";
  ctx.beginPath();
  ctx.arc(centro(caminho[0].coluna), centro(caminho[0].linha), 10, 0, 2 * Math.PI);
  ctx.fill();
  ctx.restore();
}

function desenharTabuleiro() {
  const div = document.getElementById("pecas");
  while (div.firstChild) {
    div.removeChild(div.firstChild);
  }
  for (let l = 0; l < TAMANHO; l++) {
    for (let c = 0; c < TAMANHO; c++) {
      div.appendChild(criarPosicao(l, c));
    }
  }
  desenharLinhas();
  atualizarInformacao();
}


function atualizarInformacao() {
  const azuis = jogo.tabuleiro.contarPecas(COR_HUMANO);
  const vermelhas = jogo.tabuleiro.contarPecas(COR_IA);
  document.getElementById("contagem").textContent = "Peças azuis: " + azuis + " | Peças vermelhas: " + vermelhas;

  const vez = document.getElementById("vez");
  vez.classList.remove("vezAzul");
  vez.classList.remove("vezVermelha");
  if (jogo.modo === "fimDeJogo") {
    vez.textContent = "Jogo parado";
  } else if (jogo.modo === "esperaAdversario") {
    vez.textContent = "À espera de adversário";
  } else if (jogo instanceof OnlineGame) {
    if (jogo.vez === nomeJogador) {
      vez.textContent = "Vez: tu";
    } else {
      vez.textContent = "Vez: " + jogo.vez;
    }
    if (jogo.jogadorAtual === COR_HUMANO) {
      vez.classList.add("vezAzul");
    } else {
      vez.classList.add("vezVermelha");
    }
  } else if (jogo.jogadorAtual === COR_HUMANO) {
    vez.textContent = "Vez: tu (azuis)";
    vez.classList.add("vezAzul");
  } else {
    vez.textContent = "Vez: computador (vermelhas) - a pensar";
    vez.classList.add("vezVermelha");
  }


  const botaoEmpate = document.getElementById("botaoEmpate");
  if (jogo.empateProposto && jogo.modo !== "fimDeJogo") {
    botaoEmpate.textContent = "Aceitar empate";
  } else {
    botaoEmpate.textContent = "Propor empate";
  }
}

function animarPeca(origem, destino) {
  const circulo = document.getElementById("pecas").children[origem.linha * TAMANHO + origem.coluna];
  circulo.classList.add("aMover");
  circulo.style.left = (centro(destino.coluna) - RAIO) + "px";
  circulo.style.top = (centro(destino.linha) - RAIO) + "px";
}

function criarPosicao(linha, coluna) {
  const pos = new Position(linha, coluna);
  const circulo = document.createElement("div");
  circulo.classList.add("posicao");
  circulo.style.left = (centro(coluna) - RAIO) + "px";
  circulo.style.top = (centro(linha) - RAIO) + "px";

  const peca = jogo.tabuleiro.obterPeca(pos);
  if (peca === null) {
    circulo.classList.add("vazia");
  } else {
    circulo.classList.add(peca.cor);
    if (peca.capturada) {
      circulo.classList.add("capturada");
    }
  }

  marcarDestaques(circulo, pos);
  circulo.addEventListener("click", function () {
    jogo.cliqueCasa(linha, coluna);
  });
  return circulo;
}

function marcarDestaques(circulo, pos) {
  if (jogo.modo === "esperaJogada") {
    marcarPecaComJogada(circulo, pos);
    if (contemPosicao(jogo.sopraveis, pos)) {
      circulo.classList.add("sopravel");
      circulo.classList.add("clicavel");
    }
  } else if (jogo.modo === "pecaSelecionada") {
    if (pos.igual(jogo.selecionada)) {
      circulo.classList.add("selecionada");
      circulo.classList.add("clicavel");
    } else {
      marcarPecaComJogada(circulo, pos);
    }
    if (contemPosicao(jogo.destinosSelecionada(), pos)) {
      circulo.classList.add("destino");
      circulo.classList.add("clicavel");
    }
  } else if (jogo.modo === "rede") {
    if (contemPosicao(jogo.ultimoCaminho, pos)) {
      circulo.classList.add("selecionada");
    }
    if (jogo.vez === nomeJogador) {
      circulo.classList.add("clicavel");
    }
  } else if (jogo.modo === "capturaMultipla") {
    if (pos.igual(jogo.posicaoAtual())) {
      circulo.classList.add("selecionada");
      circulo.classList.add("clicavel");
    }
    if (contemPosicao(jogo.destinosCaptura(), pos)) {
      circulo.classList.add("destino");
      circulo.classList.add("clicavel");
    }
  }
}


function marcarPecaComJogada(circulo, pos) {
  if (jogo.jogadasDaPeca(pos).length === 0) {
    return;
  }
  if (contemPosicao(jogo.podiamCapturar, pos)) {
    circulo.classList.add("podeCapturar");
  } else {
    circulo.classList.add("temJogada");
  }
  circulo.classList.add("clicavel");
}


function mostrarMensagem(texto) {
  document.getElementById("textoMensagem").textContent = texto;
  const caixa = document.getElementById("mensagens");
  caixa.classList.remove("destaque");
  void caixa.offsetWidth;
  caixa.classList.add("destaque");
}

function mostrarVez(texto) {
  document.getElementById("textoMensagem").textContent = texto;
  document.getElementById("mensagens").classList.remove("destaque");
}
