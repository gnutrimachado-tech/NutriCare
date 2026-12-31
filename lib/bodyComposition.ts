// lib/bodyComposition.ts
// Tabelas + regras de composição corporal usadas na Avaliação Física.

export type Sexo = "M" | "F";
export type CodigoImagem = 1 | 2 | 3 | 4 | 5 | 6;

export interface AvaliacaoInput {
  pesoKg: number;
  alturaCm: number;
  idade: number;
  sexo: Sexo;
  pctAgua: number;
  massaMagraKg: number; // massa livre de gordura
  massaGordaKg: number;
  bfPct: number;
  massaMuscularEsqueleticaKg?: number | null;
  imme?: number | null;
}

export interface Classificacao {
  status: "OTIMO" | "BOM" | "ATENCAO";
  cor: "verde" | "amarelo";
  label: string;
}

// IMME (Massa Muscular Esquelética, kg/m²) — matriz de referência
// por sexo e faixa etária (5 faixas), conforme tabela enviada pelo nutri.
const IMME_TABLE = {
  F: [
    { idadeMin: 18, idadeMax: 45, limite: 8.3, bom: 9.7 },
    { idadeMin: 46, idadeMax: 55, limite: 8.3, bom: 9.5 },
    { idadeMin: 56, idadeMax: 999, limite: 7.5, bom: 8.9 },
  ],
  M: [
    { idadeMin: 18, idadeMax: 25, limite: 10.8, bom: 12.6 },
    { idadeMin: 26, idadeMax: 35, limite: 10.8, bom: 12.6 },
    { idadeMin: 36, idadeMax: 45, limite: 10.8, bom: 12.6 },
    { idadeMin: 46, idadeMax: 55, limite: 10.8, bom: 12.4 },
    { idadeMin: 56, idadeMax: 999, limite: 10.0, bom: 11.5 },
  ],
} as const;

const MASSA_MUSCULAR_TABLE = {
  F: [
    { idadeMin: 18, idadeMax: 25, min: 24.5, max: 30.5 },
    { idadeMin: 26, idadeMax: 35, min: 24.5, max: 30.5 },
    { idadeMin: 36, idadeMax: 45, min: 24.5, max: 30.5 },
    { idadeMin: 46, idadeMax: 55, min: 23.0, max: 29.0 },
    { idadeMin: 56, idadeMax: 999, min: 21.5, max: 27.5 },
  ],
  M: [
    { idadeMin: 18, idadeMax: 25, min: 38.8, max: 44.0 },
    { idadeMin: 26, idadeMax: 35, min: 38.8, max: 44.0 },
    { idadeMin: 36, idadeMax: 45, min: 38.0, max: 44.0 },
    { idadeMin: 46, idadeMax: 55, min: 36.5, max: 42.5 },
    { idadeMin: 56, idadeMax: 999, min: 34.0, max: 40.0 },
  ],
} as const;

const MASSA_LIVRE_GORDURA_TABLE = {
  F: [
    { idadeMin: 18, idadeMax: 25, minimo: 42.0 },
    { idadeMin: 26, idadeMax: 35, minimo: 42.0 },
    { idadeMin: 36, idadeMax: 45, minimo: 42.0 },
    { idadeMin: 46, idadeMax: 55, minimo: 40.5 },
    { idadeMin: 56, idadeMax: 999, minimo: 38.0 },
  ],
  M: [
    { idadeMin: 18, idadeMax: 25, minimo: 58.6 },
    { idadeMin: 26, idadeMax: 35, minimo: 58.6 },
    { idadeMin: 36, idadeMax: 45, minimo: 58.6 },
    { idadeMin: 46, idadeMax: 55, minimo: 56.0 },
    { idadeMin: 56, idadeMax: 999, minimo: 53.0 },
  ],
} as const;

const MASSA_ADIPOSA_TABLE = {
  F: [
    { idadeMin: 18, idadeMax: 25, min: 8.1, max: 11.5 },
    { idadeMin: 26, idadeMax: 35, min: 8.5, max: 12.5 },
    { idadeMin: 36, idadeMax: 45, min: 10.5, max: 14.8 },
    { idadeMin: 46, idadeMax: 55, min: 12.0, max: 16.5 },
    { idadeMin: 56, idadeMax: 999, min: 13.0, max: 17.5 },
  ],
  M: [
    { idadeMin: 18, idadeMax: 25, min: 5.0, max: 9.0 },
    { idadeMin: 26, idadeMax: 35, min: 5.0, max: 9.8 },
    { idadeMin: 36, idadeMax: 45, min: 6.0, max: 11.5 },
    { idadeMin: 46, idadeMax: 55, min: 8.5, max: 14.5 },
    { idadeMin: 56, idadeMax: 999, min: 9.8, max: 15.8 },
  ],
} as const;

// IMG (Índice de Massa Gorda, kg/m²) — matriz de referência por sexo e
// faixa etária (5 faixas). 'limite'/'otimoMax' = faixa ótima da tabela.
const IMG_TABLE = {
  F: [
    { idadeMin: 18, idadeMax: 45, limite: 4.4, otimoMax: 5.3, bom: 9.3 },
    { idadeMin: 46, idadeMax: 55, limite: 5.4, otimoMax: 6.4, bom: 11.3 },
    { idadeMin: 56, idadeMax: 999, limite: 6.1, otimoMax: 7.2, bom: 12.0 },
  ],
  M: [
    { idadeMin: 18, idadeMax: 45, limite: 2.3, otimoMax: 2.9, bom: 6.0 },
    { idadeMin: 46, idadeMax: 55, limite: 3.2, otimoMax: 3.9, bom: 7.4 },
    { idadeMin: 56, idadeMax: 999, limite: 3.6, otimoMax: 4.5, bom: 8.2 },
  ],
} as const;

const PERCENTUAL_GORDURA_TABLE = {
  F: [
    { idadeMin: 18, idadeMax: 25, min: 16.3, max: 19.9 },
    { idadeMin: 26, idadeMax: 35, min: 16.1, max: 20.0 },
    { idadeMin: 36, idadeMax: 45, min: 19.1, max: 23.3 },
    { idadeMin: 46, idadeMax: 55, min: 21.1, max: 25.4 },
    { idadeMin: 56, idadeMax: 999, min: 22.1, max: 26.8 },
  ],
  M: [
    { idadeMin: 18, idadeMax: 25, min: 6.1, max: 10.0 },
    { idadeMin: 26, idadeMax: 35, min: 11.3, max: 15.0 },
    { idadeMin: 36, idadeMax: 45, min: 14.1, max: 18.0 },
    { idadeMin: 46, idadeMax: 55, min: 16.1, max: 20.4 },
    { idadeMin: 56, idadeMax: 999, min: 18.1, max: 21.0 },
  ],
} as const;

// Estas são as faixas do TXT enviado pelo usuário. Elas aparecem somente na
// coluna "Referência" do card, como valor adequado por sexo e idade.
const REFERENCIA_ADEQUADA_TABLE = {
  F: [
    { idadeMin: 18, idadeMax: 25, agua: 50.0, massaMuscularMin: 24.5, massaMuscularMax: 30.5, imme: 9.7, massaLivreGordura: 42.0, massaAdiposaMin: 8.1, massaAdiposaMax: 11.5, imgMin: 4.4, imgMax: 5.3, gorduraMin: 16.3, gorduraMax: 19.9 },
    { idadeMin: 26, idadeMax: 35, agua: 50.0, massaMuscularMin: 24.5, massaMuscularMax: 30.5, imme: 9.7, massaLivreGordura: 42.0, massaAdiposaMin: 8.5, massaAdiposaMax: 12.5, imgMin: 4.4, imgMax: 5.3, gorduraMin: 16.1, gorduraMax: 20.0 },
    { idadeMin: 36, idadeMax: 45, agua: 50.0, massaMuscularMin: 24.5, massaMuscularMax: 30.5, imme: 9.7, massaLivreGordura: 42.0, massaAdiposaMin: 10.5, massaAdiposaMax: 14.8, imgMin: 4.4, imgMax: 5.3, gorduraMin: 19.1, gorduraMax: 23.3 },
    { idadeMin: 46, idadeMax: 55, agua: 50.0, massaMuscularMin: 23.0, massaMuscularMax: 29.0, imme: 9.5, massaLivreGordura: 40.5, massaAdiposaMin: 12.0, massaAdiposaMax: 16.5, imgMin: 5.4, imgMax: 6.4, gorduraMin: 21.1, gorduraMax: 25.4 },
    { idadeMin: 56, idadeMax: 999, agua: 50.0, massaMuscularMin: 21.5, massaMuscularMax: 27.5, imme: 8.9, massaLivreGordura: 38.0, massaAdiposaMin: 13.0, massaAdiposaMax: 17.8, imgMin: 6.1, imgMax: 7.2, gorduraMin: 22.1, gorduraMax: 26.8 },
  ],
  M: [
    { idadeMin: 18, idadeMax: 25, agua: 58.0, massaMuscularMin: 38.8, massaMuscularMax: 44.0, imme: 12.6, massaLivreGordura: 58.6, massaAdiposaMin: 5.0, massaAdiposaMax: 9.0, imgMin: 2.3, imgMax: 2.9, gorduraMin: 6.1, gorduraMax: 10.0 },
    { idadeMin: 26, idadeMax: 35, agua: 58.0, massaMuscularMin: 38.8, massaMuscularMax: 44.0, imme: 12.6, massaLivreGordura: 58.6, massaAdiposaMin: 5.0, massaAdiposaMax: 9.8, imgMin: 2.3, imgMax: 2.9, gorduraMin: 11.3, gorduraMax: 15.0 },
    { idadeMin: 36, idadeMax: 45, agua: 58.0, massaMuscularMin: 38.0, massaMuscularMax: 44.0, imme: 12.6, massaLivreGordura: 58.6, massaAdiposaMin: 6.0, massaAdiposaMax: 11.5, imgMin: 2.3, imgMax: 2.9, gorduraMin: 14.1, gorduraMax: 18.0 },
    { idadeMin: 46, idadeMax: 55, agua: 58.0, massaMuscularMin: 36.5, massaMuscularMax: 42.5, imme: 12.4, massaLivreGordura: 56.0, massaAdiposaMin: 8.5, massaAdiposaMax: 14.5, imgMin: 3.2, imgMax: 3.9, gorduraMin: 16.1, gorduraMax: 20.4 },
    { idadeMin: 56, idadeMax: 999, agua: 58.0, massaMuscularMin: 34.0, massaMuscularMax: 40.0, imme: 11.5, massaLivreGordura: 53.0, massaAdiposaMin: 9.8, massaAdiposaMax: 15.8, imgMin: 3.6, imgMax: 4.5, gorduraMin: 18.1, gorduraMax: 21.0 },
  ],
} as const;

const round = (v: number, d = 2) => {
  const m = 10 ** d;
  return Math.round(v * m) / m;
};

function pegarFaixa<S extends "M" | "F">(sexo: S, idade: number, tabela: any) {
  const t = tabela[sexo];
  const encontrada = t.find((f: any) => idade >= f.idadeMin && idade <= f.idadeMax);
  // Idades abaixo da primeira faixa usam a menor faixa cadastrada, nunca
  // a última (que é destinada aos idosos). Acima da tabela, mantém a última.
  if (encontrada) return encontrada;
  return idade < t[0].idadeMin ? t[0] : t[t.length - 1];
}

function classificarTrinca(kind: "baixo-bom-alto" | "baixo-bom-excesso", value: number, limite: number, bom: number): Classificacao {
  if (kind === "baixo-bom-alto") {
    if (value >= bom) return { status: "OTIMO", cor: "verde", label: "Ótimo" };
    if (value >= limite) return { status: "BOM", cor: "verde", label: "Bom" };
    return { status: "ATENCAO", cor: "amarelo", label: "Atenção" };
  }

  if (value >= bom) return { status: "ATENCAO", cor: "amarelo", label: "Atenção" };
  if (value >= limite) return { status: "BOM", cor: "verde", label: "Bom" };
  return { status: "ATENCAO", cor: "amarelo", label: "Atenção" };
}

export function calcularIMME(massaMuscularEsqueleticaKg: number, alturaCm: number) {
  if (!alturaCm || alturaCm <= 0) return 0;
  const h = alturaCm / 100;
  return round(massaMuscularEsqueleticaKg / (h * h));
}

export function calcularIMG(massaGordaKg: number, alturaCm: number) {
  if (!alturaCm || alturaCm <= 0) return 0;
  const h = alturaCm / 100;
  return round(massaGordaKg / (h * h));
}

export function calcularFFMI(massaLivreGorduraKg: number, alturaCm: number) {
  if (!alturaCm || alturaCm <= 0) return 0;
  const h = alturaCm / 100;
  return round(massaLivreGorduraKg / (h * h));
}

export function classificarIMME(imme: number, sexo: Sexo, idade: number): Classificacao {
  const f = pegarFaixa(sexo, idade, IMME_TABLE);
  return classificarTrinca("baixo-bom-alto", imme, f.limite, f.bom);
}

export function classificarMassaMuscular(
  massaMuscularKg: number,
  sexo: Sexo,
  idade: number,
): Classificacao {
  const f = pegarFaixa(sexo, idade, MASSA_MUSCULAR_TABLE);
  if (massaMuscularKg < f.min) {
    return { status: "ATENCAO", cor: "amarelo", label: "Atenção" };
  }
  if (massaMuscularKg <= f.max) {
    return { status: "OTIMO", cor: "verde", label: "Ótimo" };
  }
  return { status: "BOM", cor: "verde", label: "Bom" };
}

export function classificarMassaLivreGordura(
  massaLivreGorduraKg: number,
  sexo: Sexo,
  idade: number,
): Classificacao {
  const f = pegarFaixa(sexo, idade, MASSA_LIVRE_GORDURA_TABLE);
  // Mantém o mínimo de referência existente como limite de Ótimo.
  // Entre 95% desse mínimo e o mínimo, classifica como Bom (verde).
  // Abaixo de 95%, classifica como Atenção (amarelo).
  const limiteBom = f.minimo * 0.95;
  if (massaLivreGorduraKg >= f.minimo) {
    return { status: "OTIMO", cor: "verde", label: "Ótimo" };
  }
  if (massaLivreGorduraKg >= limiteBom) {
    return { status: "BOM", cor: "verde", label: "Bom" };
  }
  return { status: "ATENCAO", cor: "amarelo", label: "Atenção" };
}

export function classificarMassaAdiposa(
  massaAdiposaKg: number,
  sexo: Sexo,
  idade: number,
): Classificacao {
  const f = pegarFaixa(sexo, idade, MASSA_ADIPOSA_TABLE);
  if (massaAdiposaKg >= f.min && massaAdiposaKg <= f.max) {
    return { status: "OTIMO", cor: "verde", label: "Ótimo" };
  }
  return { status: "ATENCAO", cor: "amarelo", label: "Atenção" };
}

export function classificarIMG(img: number, sexo: Sexo, idade: number): Classificacao {
  const f = pegarFaixa(sexo, idade, IMG_TABLE);
  if (img < f.limite || img > f.bom) {
    return { status: "ATENCAO", cor: "amarelo", label: "Atenção" };
  }
  if (img <= f.otimoMax) {
    return { status: "OTIMO", cor: "verde", label: "Ótimo" };
  }
  return { status: "BOM", cor: "verde", label: "Bom" };
}

export function classificarAgua(pct: number, sexo: Sexo): Classificacao {
  if (sexo === "M") {
    if (pct >= 58) return { status: "OTIMO", cor: "verde", label: "Ótimo" };
    if (pct >= 50) return { status: "BOM", cor: "verde", label: "Bom" };
    return { status: "ATENCAO", cor: "amarelo", label: "Atenção" };
  }

  if (pct >= 50) return { status: "OTIMO", cor: "verde", label: "Ótimo" };
  if (pct >= 42) return { status: "BOM", cor: "verde", label: "Bom" };
  return { status: "ATENCAO", cor: "amarelo", label: "Atenção" };
}

export function classificarFFMI(ffmi: number, sexo: Sexo): Classificacao {
  if (sexo === "M") {
    if (ffmi >= 21.5) return { status: "OTIMO", cor: "verde", label: "Ótimo" };
    if (ffmi >= 17.5) return { status: "BOM", cor: "verde", label: "Bom" };
    return { status: "ATENCAO", cor: "amarelo", label: "Atenção" };
  }

  if (ffmi >= 19.0) return { status: "OTIMO", cor: "verde", label: "Ótimo" };
  if (ffmi >= 14.5) return { status: "BOM", cor: "verde", label: "Bom" };
  return { status: "ATENCAO", cor: "amarelo", label: "Atenção" };
}

export function classificarPercentualGordura(
  bfPct: number,
  sexo: Sexo,
  idade: number,
): Classificacao {
  const faixa = pegarFaixa(sexo, idade, PERCENTUAL_GORDURA_TABLE);
  if (bfPct >= faixa.min && bfPct <= faixa.max) {
    return { status: "OTIMO", cor: "verde", label: "Ótimo" };
  }
  return { status: "ATENCAO", cor: "amarelo", label: "Atenção" };
}

function formatarReferencia(value: number) {
  return value.toLocaleString("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

export function obterReferenciasComposicao(sexo: Sexo, idade: number) {
  const adequado = pegarFaixa(sexo, idade, REFERENCIA_ADEQUADA_TABLE);

  return {
    agua: `${formatarReferencia(adequado.agua)}%`,
    massaMuscular: `${formatarReferencia(adequado.massaMuscularMin)} - ${formatarReferencia(adequado.massaMuscularMax)} kg`,
    imme: `${formatarReferencia(adequado.imme)} kg/m²`,
    massaLivreGordura: `${formatarReferencia(adequado.massaLivreGordura)} kg`,
    massaAdiposa: `${formatarReferencia(adequado.massaAdiposaMin)} - ${formatarReferencia(adequado.massaAdiposaMax)} kg`,
    img: `${formatarReferencia(adequado.imgMin)} - ${formatarReferencia(adequado.imgMax)} kg/m²`,
    gordura: `${formatarReferencia(adequado.gorduraMin)} - ${formatarReferencia(adequado.gorduraMax)}%`,
  };
}

export function escolherImagemFrontal(sexo: Sexo, ffmi: number, bfPct: number): CodigoImagem {
  if (sexo === "M") {
    if (ffmi >= 21.5) return bfPct <= 12 ? 3 : 4;
    if (ffmi >= 17.5 && ffmi < 21.5) return bfPct <= 16 ? 1 : 5;
    return bfPct <= 16 ? 6 : 2;
  }

  if (ffmi >= 19) return bfPct <= 20 ? 3 : 4;
  if (ffmi >= 14.5 && ffmi < 19) return bfPct <= 26 ? 1 : 5;
  return bfPct <= 26 ? 6 : 2;
}

function imagemPrefixo(sexo: Sexo) {
  return sexo === "M" ? "masc" : "fem";
}

export function imagemFrontalUrl(sexo: Sexo, code: CodigoImagem): string {
  // Os arquivos 1–3 foram enviados ao repositório como .png.jpg e os
  // arquivos 4–6 como .png.png. Mantemos os nomes reais para não quebrar
  // os assets que já estão publicados.
  const extensao = code <= 3 ? "png.jpg" : "png.png";
  return `/images/avaliacao/${imagemPrefixo(sexo)}-frente-${code}.${extensao}`;
}

export function imagemLateralUrl(sexo: Sexo, code: CodigoImagem): string {
  return `/images/avaliacao/${imagemPrefixo(sexo)}-lateral-${code}.png.jpg`;
}

export function resumoCompleto(input: AvaliacaoInput) {
  const bfPct = round(input.bfPct, 1);
  const pesoKg = round(input.pesoKg, 1);
  const massaGordaDireta = Number(input.massaGordaKg);
  // Mantém a mesma regra da aba Antropometria: quando há percentual de
  // gordura válido, a massa adiposa é sempre peso × percentual / 100.
  // O valor direto recebido fica como fallback para avaliações sem BF%.
  const temPercentualGordura =
    Number.isFinite(Number(input.bfPct)) && Number(input.bfPct) > 0 && Number(input.bfPct) <= 100;
  const massaGordaKg =
    temPercentualGordura && pesoKg > 0
      ? round((pesoKg * bfPct) / 100, 1)
      : Number.isFinite(massaGordaDireta) && massaGordaDireta > 0
        ? round(massaGordaDireta, 1)
        : 0;
  // Massa livre de gordura não é massa muscular esquelética.
  const massaMagraKg = round(Math.max(0, pesoKg - massaGordaKg), 1);
  const h = input.alturaCm / 100;
  const massaMuscularDireta = Number(input.massaMuscularEsqueleticaKg);
  const immeInformado =
    input.imme != null && Number.isFinite(Number(input.imme)) && Number(input.imme) > 0
      ? round(Number(input.imme))
      : 0;
  const massaMuscularEsqueleticaKg =
    Number.isFinite(massaMuscularDireta) && massaMuscularDireta > 0
      ? round(massaMuscularDireta, 1)
      : immeInformado > 0
        ? round(immeInformado * h * h, 1)
        : 0;
  const imme =
    massaMuscularEsqueleticaKg > 0
      ? calcularIMME(massaMuscularEsqueleticaKg, input.alturaCm)
      : immeInformado;
  const img = calcularIMG(massaGordaKg, input.alturaCm);
  const ffmi = calcularFFMI(massaMagraKg, input.alturaCm);
  const code = escolherImagemFrontal(input.sexo, ffmi, input.bfPct);
  const frontalUrl = imagemFrontalUrl(input.sexo, code);
  const lateralUrl = imagemLateralUrl(input.sexo, code);

  return {
    imme,
    img,
    ffmi,
    bfPct,
    pctAgua: round(input.pctAgua, 1),
    pesoKg,
    alturaCm: round(input.alturaCm, 1),
    massaMagraKg,
    massaGordaKg,
    massaMuscularEsqueleticaKg,
    classificacoes: {
      agua: classificarAgua(input.pctAgua, input.sexo),
      massaMuscular: classificarMassaMuscular(massaMuscularEsqueleticaKg, input.sexo, input.idade),
      massaLivreGordura: classificarMassaLivreGordura(massaMagraKg, input.sexo, input.idade),
      massaAdiposa: classificarMassaAdiposa(massaGordaKg, input.sexo, input.idade),
      imme: classificarIMME(imme, input.sexo, input.idade),
      img: classificarIMG(img, input.sexo, input.idade),
      ffmi: classificarFFMI(ffmi, input.sexo),
      gordura: classificarPercentualGordura(input.bfPct, input.sexo, input.idade),
    },
    imagem: {
      codigo: code,
      url: frontalUrl,
      frontalUrl,
      lateralUrl,
    },
  };
}
