// Lógica da tela que não depende do navegador: o link de compartilhamento e a
// ordem das faixas do resultado. Fica fora do index.html para ter teste
// (pasta test/, rodar com: node --test). A conta do custo continua no backend.
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.AutoCustoLogica = fabrica();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const KM_MIN = 1;
  const KM_MAX = 1000;
  const TAMANHO_MAX_CAMPO = 80;
  const LETRAS = ['A', 'B', 'C'];

  const arredondar = (n, casas) => {
    const fator = 10 ** casas;
    return Math.round((n + Number.EPSILON) * fator) / fator;
  };

  // ── Link de compartilhamento ─────────────────────────────────────────────
  // O link leva só o pedido (quais carros e quantos km por dia), nunca o
  // resultado: quem abre refaz a conta com os preços do dia.
  // Cada carro ocupa três campos (m1, o1, v1), porque os nomes de versão do
  // Inmetro trazem vírgula, parênteses e barra, e nenhum separador é seguro.
  function montarLink(endereco, { veiculos, kmDia, idioma }) {
    const url = new URL(endereco);
    url.search = '';
    url.hash = '';
    veiculos.forEach((v, i) => {
      url.searchParams.set(`m${i + 1}`, v.marca);
      url.searchParams.set(`o${i + 1}`, v.modelo);
      url.searchParams.set(`v${i + 1}`, v.versao);
    });
    url.searchParams.set('km', String(kmDia));
    if (idioma === 'en') url.searchParams.set('l', 'en');
    return url.toString();
  }

  function lerCarro(params, numero) {
    const campo = chave => (params.get(chave + numero) || '').trim();
    const carro = { marca: campo('m'), modelo: campo('o'), versao: campo('v') };
    const valores = Object.values(carro);
    if (valores.some(v => v.length > TAMANHO_MAX_CAMPO)) return 'invalido';
    return valores.every(Boolean) ? carro : null;
  }

  // Devolve o pedido que o link traz, ou null quando o endereço não é um link
  // de resultado ou veio quebrado. Nesse caso a página abre vazia, como sempre.
  function lerLink(busca) {
    const params = new URLSearchParams(busca || '');
    const carros = [1, 2, 3].map(n => lerCarro(params, n));
    if (carros.includes('invalido')) return null;
    if (!carros[0] || !carros[1]) return null;

    const km = params.get('km') || '';
    if (!/^\d{1,4}$/.test(km)) return null;
    const kmDia = Number(km);
    if (kmDia < KM_MIN || kmDia > KM_MAX) return null;

    return {
      veiculos: carros.filter(Boolean),
      kmDia,
      idioma: params.get('l') === 'en' ? 'en' : 'pt',
    };
  }

  // ── Ordem e tamanho das faixas ───────────────────────────────────────────
  // O resultado é desenhado como faixas, do carro mais barato para o mais
  // caro. O comprimento de cada faixa é o custo por mês: a mais cara ocupa a
  // largura toda e as outras são proporcionais a ela.
  function melhorCenario(v) {
    return v.cenarios.find(c => c.nome === v.cenario_recomendado) || v.cenarios[0];
  }

  function montarRanking(comparativo) {
    const linhas = comparativo.veiculos.map((v, i) => {
      const cenario = melhorCenario(v);
      return {
        letra: LETRAS[i],
        nome: v.nome,
        tipo: v.tipo,
        veiculo: v,
        cenario,
        outros: v.cenarios.filter(c => c !== cenario),
      };
    });
    // O sort do JavaScript é estável: custos iguais mantêm a ordem da tela.
    linhas.sort((a, b) => a.cenario.custo_mes - b.cenario.custo_mes);

    const custos = linhas.map(l => l.cenario.custo_mes);
    const menor = Math.min(...custos);
    const maior = Math.max(...custos);
    const haDiferenca = maior > menor;

    linhas.forEach((l, posicao) => {
      l.posicao = posicao;
      l.largura = maior > 0 ? arredondar(l.cenario.custo_mes / maior * 100, 1) : 100;
      l.maisEconomico = haDiferenca && l.cenario.custo_mes === menor;
      l.diferencaMes = arredondar(l.cenario.custo_mes - menor, 2);
    });

    const anos = linhas.map(l => l.cenario.custo_ano);
    return {
      linhas,
      vencedor: haDiferenca ? linhas[0].nome : null,
      economiaAno: haDiferenca ? arredondar(Math.max(...anos) - Math.min(...anos), 2) : 0,
    };
  }

  // ── Texto que acompanha o link ───────────────────────────────────────────
  function dinheiro(n, idioma) {
    const local = idioma === 'en' ? 'en-US' : 'pt-BR';
    return 'R$ ' + Number(n).toLocaleString(local, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function textoCompartilhar(comparativo, idioma) {
    const r = montarRanking(comparativo);
    const km = comparativo.parametros.km_dia;
    const en = idioma === 'en';
    const nomes = r.linhas.map(l => l.nome).join(en ? ' vs ' : ' x ');
    const abertura = en ? `${nomes}, driving ${km} km a day: ` : `${nomes}, rodando ${km} km por dia: `;
    if (!r.vencedor) {
      return abertura + (en ? 'the monthly cost is the same.' : 'o custo por mês é o mesmo.');
    }
    const maiorDiferenca = Math.max(...r.linhas.map(l => l.diferencaMes));
    return abertura + (en
      ? `${dinheiro(maiorDiferenca, 'en')} less per month with the ${r.vencedor}.`
      : `${dinheiro(maiorDiferenca, 'pt')} a menos por mês com o ${r.vencedor}.`);
  }

  return { montarLink, lerLink, montarRanking, textoCompartilhar, melhorCenario };
});
