// PEDIDOS AO SERVIDOR
// Faz um POST com os dados em JSON. Se a resposta trouxer "error", a promessa falha com essa mensagem
function pedido(funcao, dados) {
  return fetch(SERVIDOR + funcao, {
    method: "POST",
    body: JSON.stringify(dados)
  })
    .then(function (resposta) {
      return resposta.json();
    })
    .then(function (json) {
      if (json.error !== undefined) {
        throw new Error(json.error);
      }
      return json;
    });
}
