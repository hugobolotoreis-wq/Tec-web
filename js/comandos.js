// COMANDOS

function iniciarJogo() {
  if (jogo instanceof OnlineGame && jogo.modo !== "fimDeJogo") {
    mostrarMensagem("Tens um jogo em rede a decorrer: desiste primeiro.");
    return;
  }
  clearTimeout(jogo.temporizador);
  if (document.getElementById("adversario").value === "jogador") {
    if (senhaJogador === null) {
      mostrarMensagem("Para jogar contra outro jogador tens de entrar primeiro (Identificação).");
      return;
    }
    jogo = new OnlineGame();
    jogo.iniciar();
  } else {
    const nivel = document.getElementById("nivel").value;
    const primeiro = document.getElementById("primeiro").value;
    jogo = new Game();
    jogo.iniciar(nivel, primeiro === "eu");
  }
}

// Quem começa e o nível só contam contra o computador
function atualizarConfiguracao() {
  const contraComputador = document.getElementById("adversario").value === "computador";
  document.getElementById("primeiro").disabled = !contraComputador;
  document.getElementById("nivel").disabled = !contraComputador;
}

function abrirPainel(id) {
  document.getElementById(id).classList.remove("escondido");
}

function fecharPainel(id) {
  document.getElementById(id).classList.add("escondido");
}


function prepararPagina() {
  prepararIdentificacao();
  desenharLinhas();
  document.getElementById("adversario").addEventListener("change", atualizarConfiguracao);
  document.getElementById("botaoIniciar").addEventListener("click", iniciarJogo);
  document.getElementById("botaoEmpate").addEventListener("click", function () {
    jogo.proporEmpate();
  });
  document.getElementById("botaoDesistir").addEventListener("click", function () {
    jogo.desistir();
  });
  document.getElementById("botaoInstrucoes").addEventListener("click", function () {
    abrirPainel("painelInstrucoes");
  });
  document.getElementById("fecharInstrucoes").addEventListener("click", function () {
    fecharPainel("painelInstrucoes");
  });
  document.getElementById("botaoClassificacoes").addEventListener("click", function () {
    preencherClassificacoes();
    preencherRanking();
    abrirPainel("painelClassificacoes");
  });
  document.getElementById("fecharClassificacoes").addEventListener("click", function () {
    fecharPainel("painelClassificacoes");
  });
  desenharTabuleiro();
}


//PLAY

let nomeJogador = "Anónimo";
let senhaJogador = null;
let jogo = new Game();
prepararPagina();
