// REGRAS DO ALQUERQUE (no servidor)
// As peças são "Blue", "Red" ou null e as posições são { row, column }

const TAMANHO = 5;
const DIRECOES_TODAS = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]];
const DIRECOES_RETAS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

function tabuleiroInicial() {
  return [
    ["Red", "Red", "Red", "Red", "Red"],
    ["Red", "Red", "Red", "Red", "Red"],
    ["Red", "Red", null, "Blue", "Blue"],
    ["Blue", "Blue", "Blue", "Blue", "Blue"],
    ["Blue", "Blue", "Blue", "Blue", "Blue"]
  ];
}

function copiar(pecas) {
  const copia = [];
  for (let l = 0; l < TAMANHO; l++) {
    copia.push(pecas[l].slice());
  }
  return copia;
}

function corAdversaria(cor) {
  if (cor === "Blue") {
    return "Red";
  } else {
    return "Blue";
  }
}

// As azuis começam em baixo e andam para cima
function sentidoFrente(cor) {
  if (cor === "Blue") {
    return -1;
  } else {
    return 1;
  }
}

function ultimaFila(cor) {
  if (cor === "Blue") {
    return 0;
  } else {
    return TAMANHO - 1;
  }
}

function direcoes(pos) {
  if (pos.row % 2 === pos.column % 2) {
    return DIRECOES_TODAS;
  } else {
    return DIRECOES_RETAS;
  }
}

function andar(pos, direcao, passos) {
  return { row: pos.row + direcao[0] * passos, column: pos.column + direcao[1] * passos };
}

function dentro(pos) {
  return pos.row >= 0 && pos.row < TAMANHO && pos.column >= 0 && pos.column < TAMANHO;
}

function igual(a, b) {
  return a.row === b.row && a.column === b.column;
}

function contem(lista, pos) {
  for (let i = 0; i < lista.length; i++) {
    if (igual(lista[i], pos)) {
      return true;
    }
  }
  return false;
}

function obter(pecas, pos) {
  return pecas[pos.row][pos.column];
}

// Destinos dos movimentos simples da peça em pos
function movimentos(pecas, pos) {
  const cor = obter(pecas, pos);
  const lista = [];
  const dirs = direcoes(pos);
  for (let i = 0; i < dirs.length; i++) {
    const d = dirs[i];
    if (d[0] === -sentidoFrente(cor)) {
      continue;
    }
    if (pos.row === ultimaFila(cor) && d[0] !== 0) {
      continue;
    }
    const destino = andar(pos, d, 1);
    if (dentro(destino) && obter(pecas, destino) === null) {
      lista.push(destino);
    }
  }
  return lista;
}

// Saltos a partir de pos. O tabuleiro só muda no fim da jogada, por isso a peça
// ainda está na origem (que está no caminho) e as capturadas ainda lá estão
function saltos(pecas, pos, cor, caminho, capturadas) {
  const lista = [];
  const dirs = direcoes(pos);
  for (let i = 0; i < dirs.length; i++) {
    const meio = andar(pos, dirs[i], 1);
    const destino = andar(pos, dirs[i], 2);
    if (!dentro(destino)) {
      continue;
    }
    if (obter(pecas, meio) !== corAdversaria(cor) || contem(capturadas, meio)) {
      continue;
    }
    if (obter(pecas, destino) !== null || contem(caminho, destino)) {
      continue;
    }
    lista.push({ destino: destino, saltada: meio });
  }
  return lista;
}

function temJogadas(pecas, pos) {
  const cor = obter(pecas, pos);
  return movimentos(pecas, pos).length > 0 || saltos(pecas, pos, cor, [pos], []).length > 0;
}

function podeJogar(pecas, cor) {
  for (let l = 0; l < TAMANHO; l++) {
    for (let c = 0; c < TAMANHO; c++) {
      const pos = { row: l, column: c };
      if (obter(pecas, pos) === cor && temJogadas(pecas, pos)) {
        return true;
      }
    }
  }
  return false;
}

function pecasQuePodemCapturar(pecas, cor) {
  const lista = [];
  for (let l = 0; l < TAMANHO; l++) {
    for (let c = 0; c < TAMANHO; c++) {
      const pos = { row: l, column: c };
      if (obter(pecas, pos) === cor && saltos(pecas, pos, cor, [pos], []).length > 0) {
        lista.push(pos);
      }
    }
  }
  return lista;
}

module.exports = {
  TAMANHO,
  tabuleiroInicial,
  copiar,
  corAdversaria,
  igual,
  contem,
  obter,
  movimentos,
  saltos,
  temJogadas,
  podeJogar,
  pecasQuePodemCapturar
};
