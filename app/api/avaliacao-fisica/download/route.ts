// app/api/avaliacao-fisica/download/route.ts
// Botão "Download do PDF" — gera o PDF, DEVOLVE para download e
// TAMBÉM salva no histórico (regra do produto: histórico só grava
// quando o nutri baixa; envio por e-mail sozinho não salva).

import { NextRequest, NextResponse } from "next/server";
import React from "react";
import { getServerSession } from "next-auth";
import { prisma } from "@/lib/prisma";
import { authOptions } from "@/lib/auth";
import {
  resumoCompleto,
  obterReferenciasComposicao,
  imagemFrontalUrl,
  imagemLateralUrl,
} from "@/lib/bodyComposition";
import {
  listarUltimasTresAvaliacoes,
  extrairSnapshotDeEvolucao,
  mapaSnapshotParaNumerosComPonte,
  evolucaoPontoDeRegistro,
  ordenarAvaliacoes,
} from "@/lib/avaliacaoHistorico";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type BodyShape = {
  pacienteId?: string;
  avaliacaoId?: string | null;
  dataAvaliacao?: string | null;
  sex?: "M" | "F" | string;
  idade?: number;
  alturaCm?: number;
  pesoKg?: number;
  bodyFatPct?: number | null;
  massaLivreGorduraKg?: number | null;
  massaMuscularKg?: number | null;
  massaMuscularEsqueleticaKg?: number | null;
  imme?: number | null;
  massaAdiposaKg?: number | null;
  aguaPct?: number | null;
  protocolLabel?: string;
  compareResults?: boolean;
  currentDobras?: Record<string, number>;
  currentCircunferencias?: Record<string, number>;
  previousDobras?: Record<string, number>;
  previousCircunferencias?: Record<string, number>;
  // Ids das avaliações (1ª/2ª/3ª) marcadas nas caixas de seleção da aba Antropometria
  evolucaoSelecionadaIds?: string[];
};

function chaveData(d: Date | string | null | undefined) {
  if (!d) return "";
  if (typeof d === "string") {
    const iso = d.match(/^(\\d{4}-\\d{2}-\\d{2})/);
    if (iso) return iso[1];
  }
  const date = new Date(d);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
}

function fmtData(d: Date | string | null | undefined) {
  if (!d) return "";
  // String "YYYY-MM-DD": formata direto, sem conversão de fuso (evita o dia
  // "voltar" em fusos negativos).
  if (typeof d === "string") {
    const m = d.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  }
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return "";
  // data_avaliacao é gravada como meia-noite UTC: lê em UTC.
  const dd = String(date.getUTCDate()).padStart(2, "0");
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${date.getUTCFullYear()}`;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as BodyShape;
    const pacienteId = body?.pacienteId;
    if (!pacienteId) {
      return NextResponse.json({ ok: false, erro: "pacienteId ausente" }, { status: 400 });
    }

    const paciente = await prisma.pacientes.findUnique({ where: { id: pacienteId } });
    if (!paciente) {
      return NextResponse.json({ ok: false, erro: "Paciente não encontrado" }, { status: 404 });
    }

    const session = await getServerSession(authOptions).catch(() => null);
    const sessionNutri: any = (session as any)?.user ?? {};
    let nutricionista = {
      nome: sessionNutri?.name || "Nutricionista",
      crn: sessionNutri?.crn || "—",
      email: sessionNutri?.email,
    };
    if (!sessionNutri?.crn && nutricionista.email) {
      const nutriRow = await prisma.nutricionistas
        .findUnique({ where: { email: nutricionista.email } })
        .catch(() => null);
      if (nutriRow) nutricionista = { nome: nutriRow.nome, crn: nutriRow.crn || "—", email: nutriRow.email };
    }

    const sexo = body.sex === "F" || body.sex === "feminino" ? "F" : "M";

    const resumo = resumoCompleto({
      pesoKg: Number(body.pesoKg) || 0,
      alturaCm: Number(body.alturaCm) || 0,
      idade: Number(body.idade) || 0,
      sexo,
      pctAgua: Number(body.aguaPct) || 0,
      // Massa livre de gordura é calculada pela função compartilhada:
      // peso total - massa adiposa. Não confundir com massa muscular esquelética.
      massaMagraKg: Number(body.massaLivreGorduraKg) || 0,
      massaGordaKg: Number(body.massaAdiposaKg) || 0,
      bfPct: Number(body.bodyFatPct) || 0,
      massaMuscularEsqueleticaKg: Number(body.massaMuscularEsqueleticaKg) || 0,
      imme: Number(body.imme) || 0,
    });
    const referencias = obterReferenciasComposicao(sexo, Number(body.idade) || 0);

    // O PDF não altera o histórico. A persistência acontece exclusivamente
    // quando o nutricionista clica em "Salvar avaliação".
    const rotativas = await listarUltimasTresAvaliacoes(pacienteId);
    // Se o PDF for gerado depois de salvar, exclui o registro atual para não
    // duplicá-lo no gráfico.
    const dataAtualKey = chaveData(body.dataAvaliacao);
    const historicoAnterior = ordenarAvaliacoes(
      rotativas.filter((r) => {
        if (body.avaliacaoId && r.id === body.avaliacaoId) return false;
        const dataRegistroKey = chaveData(r.data_avaliacao || r.created_at);
        // Só considera como "Antes" avaliações com data estritamente anterior
        // à data selecionada na aba Antropometria. Mesma data ou data futura
        // nunca pode preencher a coluna anterior.
        if (dataAtualKey && dataRegistroKey) return dataRegistroKey < dataAtualKey;
        return !body.avaliacaoId || r.id !== body.avaliacaoId;
      })
    );
    const idsSelecionados = new Set(body.evolucaoSelecionadaIds || []);
    const historicoComparacao = idsSelecionados.size
      ? historicoAnterior.filter((registro) => idsSelecionados.has(registro.id))
      : historicoAnterior;
    const evolucaoHistorico = historicoAnterior.map((r) =>
      evolucaoPontoDeRegistro(r, fmtData, Number(body.alturaCm) || 0)
    );
    const evolucao = evolucaoHistorico.map(({ data, peso, massaMuscular, bfPct }) => ({
      data,
      peso,
      massaMuscular,
      bfPct,
    }));
    const evolucaoAtual = {
      data: fmtData(body.dataAvaliacao) || fmtData(new Date()),
      peso: resumo.pesoKg,
      massaMuscular: resumo.massaMuscularEsqueleticaKg,
      bfPct: resumo.bfPct,
    };
    // Mesma lista com o id de cada avaliação + a data REAL da avaliação
    // (dataAvaliacao) — o PDF ordena por ela, nunca pela data de digitação.
    const primeira = historicoComparacao[0] || null;
    const anterior = historicoComparacao[historicoComparacao.length - 1] || null;
    const anteriorSnap = anterior ? extrairSnapshotDeEvolucao(anterior) : null;
    const anteriorPonto = anterior
      ? evolucaoPontoDeRegistro(anterior, fmtData, Number(body.alturaCm) || 0)
      : null;
    // "Antes" das tabelas de Dobras/Circunferências recebe os valores da
    // avaliação imediatamente anterior. Na primeira avaliação, não há valores
    // anteriores e as medidas informadas aparecem somente na coluna "Atual".
    const primeiraSnap = primeira ? extrairSnapshotDeEvolucao(primeira) : null;
    const anteriorMedidas = historicoAnterior[historicoAnterior.length - 1] || null;
    const anteriorMedidasSnap = anteriorMedidas ? extrairSnapshotDeEvolucao(anteriorMedidas) : null;
    // Com ponte de chaves: biceps_direito/esquerdo (salvos pelo front) entram
    // nas linhas braco_direito/esquerdo do PDF — sem mexer no layout.
    // As medidas "Antes" vêm da avaliação selecionada no front-end.
    // Sem comparação ativa, não exibe dados anteriores; isso evita repetir
    // automaticamente a medida atual como se fosse uma avaliação anterior.
    const previousDobras = body.compareResults
      ? mapaSnapshotParaNumerosComPonte(body.previousDobras || {})
      : {};
    const previousCircunferencias = body.compareResults
      ? mapaSnapshotParaNumerosComPonte(body.previousCircunferencias || {})
      : {};
    const dataAvaliacaoInicial =
      primeiraSnap?.dataAvaliacao ||
      (primeira?.data_avaliacao || primeira?.created_at)?.toISOString?.() ||
      null;

    const imagemFrenteUrl = imagemFrontalUrl(sexo, resumo.imagem.codigo);
    const imagemLateralUrlV = imagemLateralUrl(sexo, resumo.imagem.codigo);

    const mod = await import("@react-pdf/renderer").catch(() => null);
    if (!mod) {
      return NextResponse.json(
        { ok: false, erro: "Instale @react-pdf/renderer (npm i @react-pdf/renderer)" },
        { status: 500 }
      );
    }
    const { renderToBuffer } = mod as any;

    const pdfMod = await import("@/lib/avaliacaoPdf").catch(() => null as any);
    if (!pdfMod?.AvaliacaoPdfDocument) {
      return NextResponse.json({ ok: false, erro: "lib/avaliacaoPdf não encontrada" }, { status: 500 });
    }
    const { AvaliacaoPdfDocument } = pdfMod;

    const doc = React.createElement(AvaliacaoPdfDocument, {
      paciente: {
        nome: paciente.nome,
        sexo,
        idade: Number(body.idade) || 0,
        altura_cm: Number(body.alturaCm) || 0,
        nascimento: paciente.data_nascimento ? new Date(paciente.data_nascimento).toISOString() : null,
      },
      dados: {
        data: fmtData(body.dataAvaliacao) || fmtData(new Date()),
        pesoKg: resumo.pesoKg,
        pctAgua: resumo.pctAgua,
        massaMagraKg: resumo.massaMagraKg,
        massaMuscularEsqueleticaKg: resumo.massaMuscularEsqueleticaKg,
        massaGordaKg: resumo.massaGordaKg,
        bfPct: resumo.bfPct,
        imme: resumo.imme,
        img: resumo.img,
        ffmi: resumo.ffmi,
        classificacaoAgua: { ...resumo.classificacoes.agua, referencia: referencias.agua },
        classificacaoMassaMuscular: { ...resumo.classificacoes.massaMuscular, referencia: referencias.massaMuscular },
        classificacaoImme: { ...resumo.classificacoes.imme, referencia: referencias.imme },
        classificacaoMassaLivre: { ...resumo.classificacoes.massaLivreGordura, referencia: referencias.massaLivreGordura },
        classificacaoMassaAdiposa: { ...resumo.classificacoes.massaAdiposa, referencia: referencias.massaAdiposa },
        classificacaoImg: { ...resumo.classificacoes.img, referencia: referencias.img },
        classificacaoFfmi: resumo.classificacoes.ffmi,
        classificacaoGordura: { ...resumo.classificacoes.gordura, referencia: referencias.gordura },
        imagemFrenteUrl,
        imagemLateralUrl: imagemLateralUrlV,
        compareResults: Boolean(body.compareResults),
        currentDobras: body.currentDobras || {},
        currentCircunferencias: mapaSnapshotParaNumerosComPonte(body.currentCircunferencias || {}),
        previousDobras,
        previousCircunferencias,
        previousSummary: anteriorSnap
          ? {
              pesoKg: anteriorSnap.resumo.pesoKg,
              bodyFatPct: anteriorSnap.resumo.bodyFatPct,
              massaMuscularKg: anteriorSnap.resumo.massaMuscularKg,
              massaMuscularEsqueleticaKg: anteriorPonto?.massaMuscular ?? null,
              massaAdiposaKg: anteriorSnap.resumo.massaAdiposaKg,
              aguaPct: anteriorSnap.resumo.aguaPct,
              imme: anteriorSnap.resumo.imme,
              img: anteriorSnap.resumo.img,
              ffmi: anteriorSnap.resumo.ffmi,
              createdAt: anterior?.created_at?.toISOString?.() || null,
              dataAvaliacao: anteriorSnap.dataAvaliacao || null,
              protocolLabel: anteriorSnap.resumo.protocolLabel || "",
            }
          : null,
        evolucao,
        evolucaoHistorico,
        evolucaoSelecionadaIds: Array.isArray(body.evolucaoSelecionadaIds)
          ? body.evolucaoSelecionadaIds
          : [],
        evolucaoAtual,
        evolucaoAtualId: body.avaliacaoId || null,
        // Data REAL da avaliação atual (a informada pelo nutri).
        dataAvaliacaoAtual: body.dataAvaliacao || null,
        dataAvaliacaoInicial,
      },
      nutricionista,
    });

    const buffer = await renderToBuffer(doc);
    const slug = slugify(paciente.nome);

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="avaliacao-${slug}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e: any) {
    return NextResponse.json({ ok: false, erro: e?.message ?? "Erro" }, { status: 500 });
  }
}

function slugify(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
