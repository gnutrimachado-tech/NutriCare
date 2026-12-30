import fs from "node:fs";
import path from "node:path";
import React from "react";
import {
  Document,
  Page,
  Text,
  View,
  Image,
  StyleSheet,
  Svg,
  Line,
  Circle,
  Rect,
  Path,
  Defs,
  LinearGradient,
  Stop,
  Font,
} from "@react-pdf/renderer";

type Classificacao = {
  status?: string;
  cor?: "verde" | "amarelo";
  label?: string;
  referencia?: string;
};

type MeasurementMap = Record<string, number | null | undefined>;

type SummarySnapshot = {
  pesoKg?: number | null;
  bodyFatPct?: number | null;
  massaMuscularKg?: number | null;
  massaMuscularEsqueleticaKg?: number | null;
  massaLivreGorduraKg?: number | null;
  massaAdiposaKg?: number | null;
  aguaPct?: number | null;
  imme?: number | null;
  img?: number | null;
  ffmi?: number | null;
  createdAt?: string | null;
  dataAvaliacao?: string | null;
  protocolLabel?: string | null;
};

type EvolutionPoint = {
  id?: string | null;
  data?: string | null;
  peso?: number | null;
  massaMuscular?: number | null;
  bfPct?: number | null;
};

type PdfProps = {
  paciente: {
    nome: string;
    sexo: "M" | "F";
    idade: number;
    altura_cm: number;
    nascimento?: string | null;
  };
  dados: {
    data: string;
    pesoKg: number;
    pctAgua: number;
    massaMagraKg: number;
    massaMuscularEsqueleticaKg?: number;
    massaGordaKg: number;
    bfPct: number;
    imme: number;
    img: number;
    ffmi: number;
    vo2max?: number | null;
    vo2ClassLabel?: string | null;
    classificacaoAgua?: Classificacao | null;
    classificacaoImme?: Classificacao;
    classificacaoImg?: Classificacao;
    classificacaoMassaMuscular?: Classificacao;
    classificacaoMassaLivre?: Classificacao;
    classificacaoMassaAdiposa?: Classificacao;
    classificacaoGordura?: Classificacao;
    classificacaoFfmi?: Classificacao;
    imagemUrl?: string;
    imagemFrenteUrl?: string;
    imagemLateralUrl?: string;
    legendaImagem?: string;
    protocolLabel?: string;
    compareResults?: boolean;
    currentDobras?: MeasurementMap;
    currentCircunferencias?: MeasurementMap;
    previousDobras?: MeasurementMap;
    previousCircunferencias?: MeasurementMap;
    previousSummary?: SummarySnapshot | null;
    evolucao?: EvolutionPoint[];
    evolucaoHistorico?: EvolutionPoint[];
    evolucaoSelecionadaIds?: string[];
    evolucaoAtual?: EvolutionPoint | null;
    evolucaoAtualId?: string | null;
    dataAvaliacaoAtual?: string | null;
    dataAvaliacaoInicial?: string | null;
  };
  nutricionista: {
    nome: string;
    crn: string;
    email?: string;
  };
};

const CIRC_LABELS: Record<string, string> = {
  pescoco: "Pescoço",
  cintura: "Cintura",
  quadril: "Quadril",
  abdomen: "Abdômen",
  peitoral: "Peitoral",
  axilar_media: "Axilar média",
  supra_espinhal: "Supra espinhal",
  biceps: "Bíceps",
  biceps_direito: "Bíceps direito",
  biceps_esquerdo: "Bíceps esquerdo",
  coxa: "Coxa",
  coxa_direita: "Coxa direita",
  coxa_esquerda: "Coxa esquerda",
  panturrilha: "Panturrilha",
  panturrilha_direita: "Panturrilha direita",
  panturrilha_esquerda: "Panturrilha esquerda",
};

const DOBRAS_LABELS: Record<string, string> = {
  tricipital: "Tricipital",
  subescapular: "Subescapular",
  axilar_media: "Axilar média",
  supra_iliaca: "Supra-ilíaca",
  abdomen: "Abdominal",
  coxa: "Coxa",
  panturrilha: "Panturrilha",
  biceps: "Bíceps",
  peitoral: "Peitoral",
  supra_espinhal: "Supra espinhal",
  coxa_proximal: "Coxa proximal",
};

const CIRC_ORDER = [
  "pescoco",
  "cintura",
  "quadril",
  "abdomen",
  "peitoral",
  "biceps_direito",
  "biceps_esquerdo",
  "coxa_direita",
  "coxa_esquerda",
  "panturrilha_direita",
  "panturrilha_esquerda",
] as const;

const DOBRAS_ORDER = [
  "peitoral",
  "axilar_media",
  "tricipital",
  "subescapular",
  "abdomen",
  "supra_iliaca",
  "coxa",
  "panturrilha",
  "biceps",
  "supra_espinhal",
] as const;

function absPublic(relPath?: string) {
  if (!relPath) return null;
  const clean = relPath.replace(/^\/+/, "");
  return path.join(process.cwd(), "public", clean);
}

const greatVibesPath = absPublic("/fonts/GreatVibes-Regular.ttf");
if (greatVibesPath && fs.existsSync(greatVibesPath)) {
  Font.register({ family: "GreatVibes", src: greatVibesPath });
}

function toFixedPt(value: number | null | undefined, digits = 1) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return "-";
  return Number(value).toFixed(digits).replace(".", ",");
}

function formatBirth(value?: string | null) {
  if (!value) return "-";
  const iso = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return `${String(d.getUTCDate()).padStart(2, "0")}/${String(
    d.getUTCMonth() + 1
  ).padStart(2, "0")}/${d.getUTCFullYear()}`;
}

function formatAssessmentDate(value?: string | null) {
  if (!value) return "Atual";
  const text = String(value);
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  const br = text.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (br) return `${br[1]}/${br[2]}/${br[3]}`;
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return text;
  return `${String(date.getUTCDate()).padStart(2, "0")}/${String(
    date.getUTCMonth() + 1
  ).padStart(2, "0")}/${date.getUTCFullYear()}`;
}

function labelSexo(sexo: "M" | "F") {
  return sexo === "F" ? "feminino" : "masculino";
}

function guessMime(filePath: string) {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  return "application/octet-stream";
}

function fileToDataUri(relPath?: string) {
  const full = absPublic(relPath);
  if (!full || !fs.existsSync(full)) return null;
  const buf = fs.readFileSync(full);
  return `data:${guessMime(full)};base64,${buf.toString("base64")}`;
}

function resolveImagePair(dados: PdfProps["dados"], sexo: "M" | "F") {
  const frente =
    dados.imagemFrenteUrl ||
    dados.imagemUrl ||
    `/images/avaliacao/${sexo === "F" ? "fem" : "masc"}-frente-1.png.jpg`;

  const lateral =
    dados.imagemLateralUrl ||
    frente.replace("-frente-", "-lateral-") ||
    `/images/avaliacao/${sexo === "F" ? "fem" : "masc"}-lateral-1.png.jpg`;

  return {
    frente: fileToDataUri(frente),
    lateral: fileToDataUri(lateral),
  };
}

function hasPositive(value: number | null | undefined) {
  return value !== null && value !== undefined && Number(value) > 0;
}

function measurementRows(
  order: readonly string[],
  labels: Record<string, string>,
  current?: MeasurementMap,
  previous?: MeasurementMap,
  compare = false
) {
  const base = order.map((key) => {
    const atual = current?.[key];
    const anterior = previous?.[key];
    return {
      key,
      label: labels[key] || key,
      anterior,
      atual,
      anteriorTxt: hasPositive(anterior) ? toFixedPt(anterior) : "—",
      atualTxt: hasPositive(atual) ? toFixedPt(atual) : "—",
    };
  });

  return compare
    ? base.filter((row) => hasPositive(row.anterior) || hasPositive(row.atual))
    : base;
}

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const PAGE_MARGIN_X = 30;
const CONTENT_WIDTH = PAGE_WIDTH - PAGE_MARGIN_X * 2;
const HAS_GREAT_VIBES = Boolean(greatVibesPath && fs.existsSync(greatVibesPath));

const styles = StyleSheet.create({
  page: {
    position: "relative",
    width: PAGE_WIDTH,
    height: PAGE_HEIGHT,
    padding: 0,
    fontFamily: "Helvetica",
    fontSize: 8,
    color: "#242824",
    backgroundColor: "#ffffff",
  },
  background: {
    position: "absolute",
    top: 0,
    left: 0,
    width: PAGE_WIDTH,
    height: PAGE_HEIGHT,
    opacity: 0.30,
  },
  header: {
    position: "absolute",
    top: 20,
    left: PAGE_MARGIN_X,
    width: CONTENT_WIDTH,
    height: 64,
    flexDirection: "row",
    alignItems: "center",
  },
  logo: {
    width: 58,
    height: 58,
    objectFit: "contain",
    marginRight: 16,
  },
  headerText: {
    flexGrow: 1,
    justifyContent: "center",
  },
  patientName: {
    fontSize: 15,
    fontWeight: 700,
    color: "#111111",
    marginBottom: 4,
  },
  patientMeta: {
    fontSize: 9.4,
    lineHeight: 1.35,
    color: "#202020",
  },
  headerRule: {
    position: "absolute",
    top: 86,
    left: PAGE_MARGIN_X,
    width: CONTENT_WIDTH,
    height: 0.8,
    backgroundColor: "#303a30",
  },
  title: {
    position: "absolute",
    top: 95,
    left: 0,
    width: PAGE_WIDTH,
    textAlign: "center",
    fontSize: 21,
    fontWeight: 800,
    color: "#111111",
  },
  card: {
    position: "absolute",
    borderWidth: 0.8,
    borderColor: "#8a9880",
    borderRadius: 7,
    paddingTop: 9,
    paddingHorizontal: 10,
    paddingBottom: 6,
    backgroundColor: "rgba(255,255,255,0.94)",
  },
  cardTitle: {
    fontSize: 9,
    fontWeight: 700,
    color: "#526c49",
    letterSpacing: 0.8,
    marginBottom: 6,
  },
  compositionCard: {
    top: 146,
    left: PAGE_MARGIN_X,
    width: 353,
    height: 198,
  },
  bodyCard: {
    top: 146,
    left: PAGE_MARGIN_X + 361,
    width: CONTENT_WIDTH - 361,
    height: 198,
  },
  compositionHead: {
    flexDirection: "row",
    paddingBottom: 3,
    marginBottom: 2,
  },
  compositionHeadText: {
    fontSize: 7.1,
    fontWeight: 700,
    color: "#777f73",
  },
  compositionRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 19,
    paddingVertical: 2,
  },
  compositionLabel: {
    width: "42%",
    paddingRight: 3,
    fontSize: 8.3,
    fontWeight: 700,
    color: "#252925",
  },
  compositionReference: {
    width: "21%",
    paddingRight: 2,
    fontSize: 7.9,
    fontWeight: 700,
    color: "#4b5149",
  },
  compositionResult: {
    width: "20%",
    paddingRight: 2,
    fontSize: 8.4,
    fontWeight: 700,
    color: "#242824",
  },
  compositionEval: {
    width: "17%",
    alignItems: "flex-start",
  },
  pill: {
    alignSelf: "flex-start",
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 1.3,
    fontSize: 6.6,
    lineHeight: 1.15,
    fontWeight: 700,
  },
  pillGreen: {
    backgroundColor: "#e4f1e2",
    color: "#34723a",
  },
  pillYellow: {
    backgroundColor: "#fbf2cf",
    color: "#8a6d00",
  },
  bodyTitle: {
    alignSelf: "flex-start",
    marginBottom: 2,
  },
  bodyImage: {
    width: "100%",
    height: 166,
    objectFit: "contain",
    alignSelf: "center",
  },
  middleCard: {
    top: 348,
    width: 171.7,
    height: 211,
  },
  circumferenceCard: {
    left: PAGE_MARGIN_X,
  },
  foldsCard: {
    left: PAGE_MARGIN_X + 181.7,
  },
  evolutionCard: {
    left: PAGE_MARGIN_X + 363.4,
  },
  measurementHead: {
    flexDirection: "row",
    paddingBottom: 3,
    marginBottom: 2,
    marginTop: 2,
  },
  measurementHeadText: {
    fontSize: 7.3,
    fontWeight: 700,
    color: "#777f73",
  },
  measurementRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 13.6,
    paddingVertical: 1,
  },
  measurementLabel: {
    width: "52%",
    paddingRight: 2,
    fontSize: 8.2,
    fontWeight: 700,
    color: "#252925",
  },
  measurementValue: {
    width: "24%",
    fontSize: 7.9,
    fontWeight: 700,
    color: "#252925",
    textAlign: "center",
  },
  evolutionIntro: {
    flexGrow: 1,
    justifyContent: "space-between",
  },
  evolutionIntroTop: {
    alignItems: "center",
    marginTop: 7,
  },
  evolutionFigures: {
    width: 74,
    height: 54,
    objectFit: "contain",
    marginBottom: 4,
  },
  evolutionIntroText: {
    fontSize: 9.2,
    fontWeight: 700,
    lineHeight: 1.2,
    color: "#3d403c",
    textAlign: "center",
  },
  evolutionNote: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 6,
    paddingHorizontal: 5,
    marginHorizontal: -4,
    borderRadius: 5,
    backgroundColor: "#e8f2e4",
  },
  evolutionNoteIcon: {
    width: 16,
    height: 16,
    marginRight: 5,
    flexShrink: 0,
  },
  evolutionNoteText: {
    width: 125,
    flexGrow: 0,
    flexShrink: 0,
    fontSize: 7.1,
    fontWeight: 700,
    lineHeight: 1.2,
    color: "#435a3e",
    textAlign: "center",
  },
  evoBlock: {
    marginBottom: 3,
  },
  evoChart: {
    width: "100%",
    height: 50,
    marginTop: 0,
  },
  comparisonCard: {
    top: 563,
    left: PAGE_MARGIN_X,
    width: CONTENT_WIDTH,
    height: 87,
    paddingTop: 8,
    paddingHorizontal: 11,
  },
  comparisonRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  comparisonBox: {
    width: "32.4%",
    minHeight: 54,
    paddingVertical: 5,
    paddingHorizontal: 5,
    alignItems: "center",
    borderWidth: 0.7,
    borderColor: "#a5aea0",
    borderRadius: 6,
    backgroundColor: "#ffffff",
  },
  comparisonLabel: {
    fontSize: 8.1,
    lineHeight: 9.2,
    fontWeight: 700,
    color: "#232823",
    marginBottom: 1,
  },
  comparisonValue: {
    fontSize: 13,
    fontWeight: 800,
    color: "#181b18",
  },
  comparisonDelta: {
    fontSize: 7.5,
    marginTop: 2,
  },
  comparisonChart: {
    width: 116,
    height: 38,
    marginTop: 4,
    alignSelf: "center",
  },
  footerLayer: {
    position: "absolute",
    top: 0,
    left: 0,
    width: PAGE_WIDTH,
    height: PAGE_HEIGHT,
  },
  signature: {
    position: "absolute",
    top: PAGE_HEIGHT - 56 - 27,
    left: PAGE_MARGIN_X,
    fontSize: 17,
    fontWeight: 700,
    color: "#222222",
    fontFamily: HAS_GREAT_VIBES ? "GreatVibes" : "Helvetica-Oblique",
  },
  signatureRule: {
    position: "absolute",
    top: PAGE_HEIGHT - 56 - 6,
    left: PAGE_MARGIN_X,
    height: 0.7,
    backgroundColor: "#333333",
  },
  crn: {
    position: "absolute",
    top: PAGE_HEIGHT - 56 + 5,
    left: PAGE_MARGIN_X,
    fontSize: 15,
    fontWeight: 700,
    color: "#3c3c3c",
    fontFamily: HAS_GREAT_VIBES ? "GreatVibes" : "Helvetica-Oblique",
  },
  footerLogo: {
    position: "absolute",
    top: PAGE_HEIGHT - 54 - 42,
    left: PAGE_WIDTH - PAGE_MARGIN_X - 42,
    width: 42,
    height: 42,
    objectFit: "contain",
    opacity: 0.16,
  },
});

function EvaluationPill({ classification }: { classification?: Classificacao | null }) {
  if (!classification?.label) return null;
  return (
    <Text
      style={[
        styles.pill,
        classification.cor === "amarelo" ? styles.pillYellow : styles.pillGreen,
      ]}
    >
      {classification.label}
    </Text>
  );
}

function CompositionRow({
  label,
  reference,
  result,
  classification,
}: {
  label: string;
  reference?: string;
  result: string;
  classification?: Classificacao | null;
}) {
  return (
    <View style={styles.compositionRow}>
      <Text style={styles.compositionLabel}>{label}</Text>
      <Text style={styles.compositionReference}>{reference ?? "—"}</Text>
      <Text style={styles.compositionResult}>{result}</Text>
      <View style={styles.compositionEval}>
        <EvaluationPill classification={classification} />
      </View>
    </View>
  );
}

function MeasurementCard({
  title,
  rows,
}: {
  title: string;
  rows: Array<{ key: string; label: string; anteriorTxt: string; atualTxt: string }>;
}) {
  // Mantém as colunas Antes e Atual sempre visíveis; quando não há
  // avaliação anterior, os valores anteriores permanecem como traços.
  const temAvaliacaoAnterior = true;
  const labelWidth = "52%";
  const valueWidth = "24%";
  return (
    <>
      <Text style={styles.cardTitle}>{title}</Text>
      <View style={styles.measurementHead}>
        <Text style={[styles.measurementHeadText, { width: labelWidth }]}>
          {title.startsWith("DOBRAS") ? "Dobra" : "Medida"}
        </Text>
        {temAvaliacaoAnterior ? (
          <Text style={[styles.measurementHeadText, { width: valueWidth, textAlign: "center" }]}>
            Antes
          </Text>
        ) : null}
        <Text style={[styles.measurementHeadText, { width: valueWidth, textAlign: "center" }]}>
          Atual
        </Text>
      </View>
      {rows.map((row) => (
        <View style={styles.measurementRow} key={row.key}>
          <Text style={[styles.measurementLabel, { width: labelWidth }]}>{row.label}</Text>
          {temAvaliacaoAnterior ? (
            <Text style={styles.measurementValue}>{row.anteriorTxt}</Text>
          ) : null}
          <Text style={styles.measurementValue}>{row.atualTxt}</Text>
        </View>
      ))}
    </>
  );
}

function EvolutionFigure() {
  const silhouette = fileToDataUri("/images/avaliacao/silueta.png");
  return silhouette ? <Image src={silhouette} style={styles.evolutionFigures} /> : null;
}

function ChartBarsIcon() {
  return (
    <Svg width={16} height={16} viewBox="0 0 16 16" style={styles.evolutionNoteIcon}>
      <Rect x={1} y={9} width={3} height={6} rx={0.5} fill="#5b7d50" />
      <Rect x={6} y={5} width={3} height={10} rx={0.5} fill="#5b7d50" />
      <Rect x={11} y={1} width={3} height={14} rx={0.5} fill="#5b7d50" />
    </Svg>
  );
}

function EvolutionIntro() {
  return (
    <View style={styles.evolutionIntro}>
      <View style={styles.evolutionIntroTop}>
        <EvolutionFigure />
        <Text style={styles.evolutionIntroText}>
          Acompanhe aqui seus resultados ao
          {"\n"}longo do tempo, com base nos
          {"\n"}parâmetros avaliados
        </Text>
      </View>
      <View style={styles.evolutionNote}>
        <ChartBarsIcon />
        <Text style={styles.evolutionNoteText}>
          Na sua próxima avaliação, este
          {"\n"}espaço exibirá um gráfico com sua
          {"\n"}evolução de peso, massa livre de gordura e
          {"\n"}% de gordura
        </Text>
      </View>
    </View>
  );
}

type ChartPoint = { label: string; weight: number; muscle: number; fat: number; fatFreeMass: number };

function buildChartSeries(
  dados: PdfProps["dados"],
  muscleMassKg: number,
  alturaCm: number
): ChartPoint[] {
  const selectedIds = new Set(dados.evolucaoSelecionadaIds || []);
  const chartValue = (value: number | null | undefined) =>
    value === null || value === undefined ? Number.NaN : Number(value);
  const selectedHistory = (dados.evolucaoHistorico || [])
    .filter((point) => point.id && selectedIds.has(point.id))
    .map((point) => ({
      label: formatAssessmentDate(point.data),
      weight: chartValue(point.peso),
      muscle: chartValue(point.massaMuscular),
      fat: chartValue(point.bfPct),
      fatFreeMass:
        point.peso != null && point.bfPct != null &&
        Number.isFinite(Number(point.peso)) && Number.isFinite(Number(point.bfPct))
          ? Number(point.peso) * (1 - Number(point.bfPct) / 100)
          : Number.NaN,
    }))
    .filter(
      (point) =>
        hasPositive(point.weight) ||
        hasPositive(point.muscle) ||
        (Number.isFinite(point.fat) && point.fat >= 0)
    );

  const fallback = dados.previousSummary;
  const fallbackMuscle = skeletalMuscleFromSummary(fallback, alturaCm);
  const history = selectedHistory.length
    ? selectedHistory
    : dados.compareResults && fallback
      ? [
          {
            label: formatAssessmentDate(fallback.dataAvaliacao || fallback.createdAt),
            weight: chartValue(fallback.pesoKg),
            muscle: chartValue(fallbackMuscle),
            fat: chartValue(fallback.bodyFatPct),
            fatFreeMass: hasPositive(fallback.massaLivreGorduraKg)
              ? Number(fallback.massaLivreGorduraKg)
              : hasPositive(fallback.pesoKg) && Number.isFinite(Number(fallback.bodyFatPct))
                ? Number(fallback.pesoKg) * (1 - Number(fallback.bodyFatPct) / 100)
                : Number.NaN,
          },
        ]
      : [];

  const current = dados.evolucaoAtual;
  return [
    ...history,
    {
      label: formatAssessmentDate(dados.dataAvaliacaoAtual || current?.data || dados.data),
      weight: Number(current?.peso ?? dados.pesoKg),
      muscle: Number(current?.massaMuscular ?? muscleMassKg),
      fat: Number(current?.bfPct ?? dados.bfPct),
      fatFreeMass:
        Number(current?.peso ?? dados.pesoKg) > 0 &&
        Number.isFinite(Number(current?.bfPct ?? dados.bfPct)) &&
        Number(current?.bfPct ?? dados.bfPct) >= 0 &&
        Number(current?.bfPct ?? dados.bfPct) <= 100
          ? Number(current?.peso ?? dados.pesoKg) *
            (1 - Number(current?.bfPct ?? dados.bfPct) / 100)
          : Number.NaN,
    },
  ];
}

function skeletalMuscleFromSummary(
  summary: SummarySnapshot | null | undefined,
  alturaCm: number
) {
  if (hasPositive(summary?.massaMuscularEsqueleticaKg)) {
    return Number(summary?.massaMuscularEsqueleticaKg);
  }
  if (hasPositive(summary?.massaMuscularKg)) {
    return Number(summary?.massaMuscularKg) * 0.45;
  }
  if (hasPositive(summary?.imme) && alturaCm > 0) {
    return Number(summary?.imme) * (alturaCm / 100) ** 2;
  }
  return null;
}

function EvolutionTrend({
  title,
  color,
  values,
}: {
  title: string;
  color: string;
  values: Array<{ label: string; value: number }>;
}) {
  const W = 148;
  const H = 50;
  const centerX = W / 2;
  const arcY = 34;
  const radius = 25;
  const valid = values.filter(
    (point) => Number.isFinite(point.value) && point.value >= 0
  );
  const first = valid[0];
  const current = valid[valid.length - 1];
  const firstValue = first?.value ?? 0;
  const currentValue = current?.value ?? 0;
  const variationWindow = Math.max(Math.abs(firstValue) * 0.12, 1);
  const variation = first && current
    ? (currentValue - firstValue) / (variationWindow * 2)
    : 0;
  const progress = Math.max(0.08, Math.min(0.92, 0.5 + variation));
  const trackColor =
    color === "#73956a" ? "#dfe9dc" : color === "#4a7dbd" ? "#d8e1ef" : "#efbebe";
  const makeArcPath = (arcProgress: number) => {
    const steps = Math.max(8, Math.ceil(arcProgress * 24));
    return Array.from({ length: steps + 1 }, (_, index) => {
      const angle = Math.PI - (Math.PI * arcProgress * index) / steps;
      const x = centerX + radius * Math.cos(angle);
      const y = arcY - radius * Math.sin(angle);
      return `${index === 0 ? "M" : "L"} ${x} ${y}`;
    }).join(" ");
  };

  return (
    <View style={styles.evoBlock}>
      <Text style={{ fontSize: 8.1, fontWeight: 700, color: "#1a1a1a", marginBottom: 3 }}>
        {title}
      </Text>
      <Svg width={W} height={H} style={styles.evoChart}>
        <Path
          d={makeArcPath(1)}
          fill="none"
          stroke={trackColor}
          strokeWidth={7}
          strokeLinecap="round"
        />
        {current ? (
          <Path
            d={makeArcPath(progress)}
            fill="none"
            stroke={color}
            strokeWidth={7}
            strokeLinecap="round"
          />
        ) : null}
        {first ? (
          <>
            <Text x={10} y={33} textAnchor="start" style={{ fontSize: 7, fill: "#1a1a1a" }}>
              {toFixedPt(firstValue)}
            </Text>
            <Text x={10} y={47} textAnchor="start" style={{ fontSize: 6, fill: "#888" }}>
              {first.label}
            </Text>
          </>
        ) : null}
        {current ? (
          <>
            <Text
              x={centerX}
              y={38}
              textAnchor="middle"
              style={{ fontSize: 10, fill: "#1a1a1a", fontWeight: 700 }}
            >
              {toFixedPt(currentValue)}
            </Text>
            <Text
              x={W - 10}
              y={33}
              textAnchor="end"
              style={{ fontSize: 7, fill: "#1a1a1a" }}
            >
              {toFixedPt(currentValue)}
            </Text>
            <Text x={W - 10} y={47} textAnchor="end" style={{ fontSize: 6, fill: "#888" }}>
              {current.label}
            </Text>
          </>
        ) : null}
      </Svg>
    </View>
  );
}

function EvolutionSparkline({
  points,
  color,
}: {
  points: Array<{ label: string; value: number }>;
  color: string;
}) {
  const W = 116;
  const H = 38;
  const left = 8;
  const right = 8;
  const top = 6;
  const bottom = 11;
  const valid = points.filter(
    (point) => Number.isFinite(point.value) && point.value > 0
  );
  if (!valid.length) return null;

  const graphPoints =
    valid.length === 2
      ? [
          valid[0],
          {
            label: valid[1].label,
            value: (valid[0].value + valid[1].value) / 2,
          },
          valid[1],
        ]
      : valid;
  const values = graphPoints.map((point) => point.value);
  const minValue = Math.min(...values);
  const maxValue = Math.max(...values);
  const spread = Math.max(maxValue - minValue, Math.abs(maxValue) * 0.08, 1);
  const scaleMin = minValue - spread * 0.25;
  const scaleMax = maxValue + spread * 0.25;
  const plotW = W - left - right;
  const plotH = H - top - bottom;
  const plotted = graphPoints.map((point, index) => ({
    ...point,
    x: graphPoints.length === 1
      ? left + plotW / 2
      : left + (plotW * index) / (graphPoints.length - 1),
    y: top + ((scaleMax - point.value) / Math.max(1, scaleMax - scaleMin)) * plotH,
  }));
  const lineD = plotted
    .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`)
    .join(" ");
  const first = plotted[0];
  const last = plotted[plotted.length - 1];
  const baselineY = top + plotH;
  const areaD = `${lineD} L ${last.x} ${baselineY} L ${first.x} ${baselineY} Z`;
  const gradientId = `evolution-gradient-${color.replace("#", "")}`;

  return (
    <Svg width={W} height={H} style={styles.comparisonChart}>
      <Defs>
        <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor={color} stopOpacity={0.28} />
          <Stop offset="100%" stopColor={color} stopOpacity={0.02} />
        </LinearGradient>
      </Defs>
      <Line
        x1={left}
        y1={baselineY}
        x2={W - right}
        y2={baselineY}
        stroke="#e1e1e1"
        strokeWidth={0.7}
      />
      <Path d={areaD} fill={`url(#${gradientId})`} stroke="none" />
      <Path d={lineD} fill="none" stroke={color} strokeWidth={1.2} />
      {plotted.map((point, index) => (
        <Circle
          key={`comparison-point-${index}`}
          cx={point.x}
          cy={point.y}
          r={2.1}
          fill="#fff"
          stroke={color}
          strokeWidth={1.1}
        />
      ))}
      {plotted.map((point, index) => (
        <Text
          key={`comparison-date-${index}`}
          x={point.x}
          y={H - 1}
          textAnchor="middle"
          style={{ fontSize: 5.5, fill: "#888" }}
        >
          {point.label}
        </Text>
      ))}
    </Svg>
  );
}

function ComparisonBox({
  label,
  value,
  unit,
  delta,
  points,
  color,
}: {
  label: string;
  value: number;
  unit: string;
  delta: number | null;
  points: Array<{ label: string; value: number }>;
  color: string;
}) {
  const valid = points.filter((point) => Number.isFinite(point.value));
  const deltaColor = "#7b8178";
  const deltaLabel = "—";

  return (
    <View style={styles.comparisonBox}>
      <Text style={[styles.comparisonLabel, { color }]}>{label}</Text>
      <Text style={styles.comparisonValue}>
        {toFixedPt(value)} {unit}
      </Text>
      <Text style={[styles.comparisonDelta, { color: deltaColor }]}>{deltaLabel}</Text>
      {valid.length > 1 ? <EvolutionSparkline points={valid} color={color} /> : null}
    </View>
  );
}

export function AvaliacaoPdfDocument({ paciente, dados, nutricionista }: PdfProps) {
  const logo = fileToDataUri("/logo-nutricare.png");
  const fundo =
    fileToDataUri("/layouts/publicfundo-layout.jpg.jpg") ||
    fileToDataUri("/layouts/fundo-layout.jpg") ||
    fileToDataUri("/fundo-layout.jpg");
  const { frente } = resolveImagePair(dados, paciente.sexo);
  const massaLivreGorduraPdf = Math.max(
    0,
    Number(dados.pesoKg) - Number(dados.massaGordaKg)
  );
  const muscleFromDirect = Number(dados.massaMuscularEsqueleticaKg);
  const muscleFromImme =
    hasPositive(dados.imme) && Number(paciente.altura_cm) > 0
      ? Number(dados.imme) * (Number(paciente.altura_cm) / 100) ** 2
      : 0;
  // Nunca reutiliza massa livre de gordura como massa muscular.
  // Se o campo legado vier igual à massa livre de gordura, tenta o valor
  // reconstruído pelo IMME; se também coincidir, deixa o músculo sem valor.
  const muscleMassKg =
    hasPositive(muscleFromDirect) &&
    Math.abs(muscleFromDirect - massaLivreGorduraPdf) > 0.2
      ? muscleFromDirect
      : hasPositive(muscleFromImme) &&
          Math.abs(muscleFromImme - massaLivreGorduraPdf) > 0.2
        ? muscleFromImme
        : 0;
  const immePdf =
    hasPositive(muscleMassKg) && Number(paciente.altura_cm) > 0
      ? muscleMassKg / (Number(paciente.altura_cm) / 100) ** 2
      : 0;
  const circRows = measurementRows(
    CIRC_ORDER,
    CIRC_LABELS,
    dados.currentCircunferencias,
    dados.previousCircunferencias,
    false
  );
  const dobraRows = measurementRows(
    DOBRAS_ORDER,
    DOBRAS_LABELS,
    dados.currentDobras,
    dados.previousDobras,
    false
  );
  const chartSeries = buildChartSeries(dados, muscleMassKg, paciente.altura_cm);
  const showEvolutionCharts = Boolean(dados.compareResults && chartSeries.length > 1);
  const currentWeight = Number(dados.evolucaoAtual?.peso ?? dados.pesoKg);
  const currentMuscle = Number(dados.evolucaoAtual?.massaMuscular ?? muscleMassKg);
  const currentFat = Number(dados.evolucaoAtual?.bfPct ?? dados.bfPct);
  const currentFatFreeMass =
    currentWeight * (1 - currentFat / 100);
  const previous = dados.previousSummary;
  const previousFatFreeMass = hasPositive(previous?.massaLivreGorduraKg)
    ? Number(previous?.massaLivreGorduraKg)
    : hasPositive(previous?.pesoKg) && Number.isFinite(Number(previous?.bodyFatPct))
      ? Number(previous?.pesoKg) * (1 - Number(previous?.bodyFatPct) / 100)
      : null;
  const comparisonPoints = [
    ...chartSeries.map((point) => ({
      label: point.label,
      weight: point.weight,
      muscle: point.muscle,
      fat: point.fat,
      fatFreeMass: point.fatFreeMass,
    })),
  ];
  const deltaWeight = previous?.pesoKg != null ? currentWeight - Number(previous.pesoKg) : null;
  const deltaFatFreeMass =
    previousFatFreeMass != null ? currentFatFreeMass - previousFatFreeMass : null;
  const deltaFat = previous?.bodyFatPct != null ? currentFat - Number(previous.bodyFatPct) : null;
  const fullNutriText = nutricionista?.nome
    ? `Nutricionista: ${nutricionista.nome.trim()}`
    : "Nutricionista:";
  const crnText = nutricionista?.crn ? `CRN: ${nutricionista.crn}` : "CRN:";
  const signatureWidth = Math.min(
    Math.max(fullNutriText.length * 6.2, crnText.length * 5.8),
    CONTENT_WIDTH - 24
  );

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        {fundo ? <Image src={fundo} style={styles.background} fixed /> : null}

        <View style={styles.header} fixed>
          {logo ? <Image src={logo} style={styles.logo} /> : null}
          <View style={styles.headerText}>
            <Text style={styles.patientName}>{paciente.nome}</Text>
            <Text style={styles.patientMeta}>
              nascimento: {formatBirth(paciente.nascimento)} | peso: {toFixedPt(dados.pesoKg)} kg
            </Text>
            <Text style={styles.patientMeta}>
              altura: {toFixedPt(paciente.altura_cm, 0)} cm | sexo: {labelSexo(paciente.sexo)} |
              avaliação realizada:{" "}
              {formatAssessmentDate(dados.dataAvaliacaoAtual || dados.data)}
            </Text>
          </View>
        </View>
        <View style={styles.headerRule} />
        <Text style={styles.title}>AVALIAÇÃO FÍSICA</Text>

        <View style={[styles.card, styles.compositionCard]}>
          <Text style={styles.cardTitle}>COMPOSIÇÃO CORPORAL</Text>
          <View style={styles.compositionHead}>
            <Text style={[styles.compositionHeadText, { width: "42%" }]}>Parâmetro</Text>
            <Text style={[styles.compositionHeadText, { width: "21%" }]}>Referência</Text>
            <Text style={[styles.compositionHeadText, { width: "20%" }]}>Resultado</Text>
            <Text style={[styles.compositionHeadText, { width: "17%" }]}>Avaliação</Text>
          </View>
          <CompositionRow label="Peso" reference="" result={`${toFixedPt(dados.pesoKg)} kg`} />
          <CompositionRow
            label="% de água corporal"
            reference={dados.classificacaoAgua?.referencia}
            result={hasPositive(dados.pctAgua) ? `${toFixedPt(dados.pctAgua)}%` : "—"}
            classification={dados.classificacaoAgua}
          />
          <CompositionRow
            label="Massa muscular"
            reference={dados.classificacaoMassaMuscular?.referencia}
            result={hasPositive(muscleMassKg) ? `${toFixedPt(muscleMassKg)} kg` : "—"}
            classification={hasPositive(muscleMassKg) ? dados.classificacaoMassaMuscular : null}
          />
          <CompositionRow
            label={"Índice de Massa Muscular\nEsquelética"}
            reference={dados.classificacaoImme?.referencia}
            result={hasPositive(immePdf) ? `${toFixedPt(immePdf, 2)} kg/m²` : "—"}
            classification={hasPositive(immePdf) ? dados.classificacaoImme : null}
          />
          <CompositionRow
            label="Massa livre de gordura"
            reference={dados.classificacaoMassaLivre?.referencia}
            result={`${toFixedPt(massaLivreGorduraPdf)} kg`}
            classification={dados.classificacaoMassaLivre}
          />
          <CompositionRow
            label="Massa adiposa"
            reference={dados.classificacaoMassaAdiposa?.referencia}
            result={`${toFixedPt(dados.massaGordaKg)} kg`}
            classification={dados.classificacaoMassaAdiposa}
          />
          <CompositionRow
            label="% de gordura"
            reference={dados.classificacaoGordura?.referencia}
            result={`${toFixedPt(dados.bfPct)}%`}
            classification={dados.classificacaoGordura}
          />
        </View>

        <View style={[styles.card, styles.bodyCard]}>
          <Text style={[styles.cardTitle, styles.bodyTitle]}>BIOTIPO CORPORAL</Text>
          {frente ? <Image src={frente} style={styles.bodyImage} /> : null}
        </View>

        <View style={[styles.card, styles.middleCard, styles.circumferenceCard]}>
          <MeasurementCard title="CIRCUNFERÊNCIAS (cm)" rows={circRows} />
        </View>
        <View style={[styles.card, styles.middleCard, styles.foldsCard]}>
          <MeasurementCard title="DOBRAS CUTÂNEAS (mm)" rows={dobraRows} />
        </View>
        <View style={[styles.card, styles.middleCard, styles.evolutionCard]}>
          <Text style={styles.cardTitle}>EVOLUÇÃO</Text>
          {showEvolutionCharts ? (
            <>
              <EvolutionTrend
                title="Peso (kg)"
                color="#73956a"
                values={chartSeries.map((point) => ({ label: point.label, value: point.weight }))}
              />
              <EvolutionTrend
                title="Massa muscular (kg)"
                color="#4a7dbd"
                values={chartSeries.map((point) => ({ label: point.label, value: point.muscle }))}
              />
              <EvolutionTrend
                title="% de gordura"
                color="#c62828"
                values={chartSeries.map((point) => ({ label: point.label, value: point.fat }))}
              />
            </>
          ) : (
            <EvolutionIntro />
          )}
        </View>

        <View style={[styles.card, styles.comparisonCard]}>
          <Text style={styles.cardTitle}>EVOLUÇÃO COMPARATIVA</Text>
          <View style={styles.comparisonRow}>
            <ComparisonBox
              label="Peso"
              value={currentWeight}
              unit="kg"
              delta={deltaWeight}
              points={comparisonPoints.map(({ label, weight }) => ({ label, value: weight }))}
              color="#262d26"
            />
            <ComparisonBox
              label={"Massa livre de\ngordura"}
              value={currentFatFreeMass}
              unit="kg"
              delta={deltaFatFreeMass}
              points={comparisonPoints.map(({ label, fatFreeMass }) => ({ label, value: fatFreeMass }))}
              color="#4a7dbd"
            />
            <ComparisonBox
              label="% de gordura"
              value={currentFat}
              unit="%"
              delta={deltaFat}
              points={comparisonPoints.map(({ label, fat }) => ({ label, value: fat }))}
              color="#c62828"
            />
          </View>
        </View>

        <View style={styles.footerLayer} fixed>
          <Text style={styles.signature}>{fullNutriText}</Text>
          <View style={[styles.signatureRule, { width: signatureWidth }]} />
          <Text style={styles.crn}>{crnText}</Text>
          {logo ? <Image src={logo} style={styles.footerLogo} /> : null}
        </View>
      </Page>
    </Document>
  );
}

export default AvaliacaoPdfDocument;
