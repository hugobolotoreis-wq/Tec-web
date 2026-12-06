// IDENTIFICAÇÃO
function mostrarSeparador(qual) {
  const formEntrar = document.getElementById("formEntrar");
  const formRegistar = document.getElementById("formRegistar");
  const separadorEntrar = document.getElementById("separadorEntrar");
  const separadorRegistar = document.getElementById("separadorRegistar");
  if (qual === "entrar") {
    formEntrar.classList.remove("escondido");
    formRegistar.classList.add("escondido");
    separadorEntrar.classList.add("ativo");
    separadorRegistar.classList.remove("ativo");
  } else {
    formEntrar.classList.add("escondido");
    formRegistar.classList.remove("escondido");
    separadorEntrar.classList.remove("ativo");
    separadorRegistar.classList.add("ativo");
  }
  avisoIdentificacao("");
}


function avisoIdentificacao(texto) {
  document.getElementById("avisoIdentificacao").textContent = texto;
}


function entrar() {
  const nome = document.getElementById("utilizador").value.trim();
  const senha = document.getElementById("senha").value;
  if (nome === "" || senha === "") {
    avisoIdentificacao("Preenche o utilizador e a senha.");
    return;
  }
  avisoIdentificacao("A verificar...");
  verificarConta(nome, senha)
    .then(function (existe) {
      if (existe) {
        iniciarSessao(nome, senha);
      } else {
        avisoIdentificacao("Utilizador ou senha errados. Se ainda não tens conta, usa Registar.");
      }
    })
    .catch(function (erro) {
      avisoIdentificacao("Erro do servidor: " + erro.message);
    });
}


// O protocolo não tem login: o register cria a conta se o nick for novo. Para o Entrar não
// criar contas, verifica-se a senha com um pedido que só autentica: um leave sem jogo
// responde "Invalid game reference" se o nick e a senha estão certos, e 401 se não.
function verificarConta(nome, senha) {
  return pedido("leave", { nick: nome, password: senha, game: "" })
    .then(function () {
      return true;
    })
    .catch(function (erro) {
      if (erro.message === "Invalid game reference") {
        return true;
      }
      if (erro.message === "Invalid nick or password") {
        return false;
      }
      throw erro;
    });
}


function registar() {
  const nome = document.getElementById("novoUtilizador").value.trim();
  const senha = document.getElementById("novaSenha").value;
  const confirmacao = document.getElementById("confirmarSenha").value;
  if (nome === "" || senha === "") {
    avisoIdentificacao("Preenche o utilizador e a senha.");
    return;
  }
  if (senha !== confirmacao) {
    avisoIdentificacao("As senhas não são iguais.");
    return;
  }
  avisoIdentificacao("A verificar...");
  // Se o nome já existe (com esta ou outra senha) não é um registo: manda para o Entrar
  verificarConta(nome, senha)
    .then(function (existe) {
      if (existe) {
        avisoIdentificacao("Esse nome já está registado. Usa Entrar.");
        return;
      }
      return pedido("register", { nick: nome, password: senha })
        .then(function () {
          iniciarSessao(nome, senha);
        });
    })
    .catch(function (erro) {
      if (erro.message === "User registered with a different password") {
        avisoIdentificacao("Esse nome já está registado. Escolhe outro.");
      } else {
        avisoIdentificacao("Erro do servidor: " + erro.message);
      }
    });
}


function iniciarSessao(nome, senha) {
  nomeJogador = nome;
  senhaJogador = senha;
  avisoIdentificacao("");
  document.getElementById("nomeSessao").textContent = nome;
  document.getElementById("semSessao").classList.add("escondido");
  document.getElementById("comSessao").classList.remove("escondido");
  limparCamposIdentificacao();
}


function sair() {
  if (jogo instanceof OnlineGame && jogo.modo !== "fimDeJogo") {
    jogo.desistir();
  }
  nomeJogador = "Anónimo";
  senhaJogador = null;
  document.getElementById("comSessao").classList.add("escondido");
  document.getElementById("semSessao").classList.remove("escondido");
  mostrarSeparador("entrar");
}


function limparCamposIdentificacao() {
  const campos = ["utilizador", "senha", "novoUtilizador", "novaSenha", "confirmarSenha"];
  for (let i = 0; i < campos.length; i++) {
    document.getElementById(campos[i]).value = "";
  }
}


function prepararIdentificacao() {
  document.getElementById("separadorEntrar").addEventListener("click", function () {
    mostrarSeparador("entrar");
  });
  document.getElementById("separadorRegistar").addEventListener("click", function () {
    mostrarSeparador("registar");
  });
  document.getElementById("botaoEntrar").addEventListener("click", entrar);
  document.getElementById("botaoRegistar").addEventListener("click", registar);
  document.getElementById("botaoSair").addEventListener("click", sair);
}
