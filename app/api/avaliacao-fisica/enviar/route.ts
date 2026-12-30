// app/api/avaliacao-fisica/enviar/route.ts
// Botão "Enviar avaliação física" — SÓ ENVIA por e-mail (Brevo).
// NÃO salva no histórico (isso só acontece no /download).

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
import { sendBrevoEmail, bufferToBase64 } from "@/lib/brevoEmail";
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
    let nutricionista: { nome: string; crn: string; email?: string } = {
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

    // Evolução: 1ª (fixa) + 2ª + 3ª = ATUAL (ainda não gravada porque envio não salva).
    // REGRA: ordena pela DATA DA AVALIAÇÃO informada pelo nutri.
    const dataAtualKey = chaveData(body.dataAvaliacao);
    const rotativas = ordenarAvaliacoes(
      (await listarUltimasTresAvaliacoes(pacienteId)).filter((r) => {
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
      ? rotativas.filter((registro) => idsSelecionados.has(registro.id))
      : rotativas;
    // Mesma lista com o id de cada avaliação + a data REAL da avaliação —
    // alimenta as caixas de seleção e a ordenação no PDF.
    const evolucaoHistorico = rotativas.map((r) =>
      evolucaoPontoDeRegistro(r, fmtData, Number(body.alturaCm) || 0)
    );
    const evolucaoBanco = evolucaoHistorico.map(({ data, peso, massaMuscular, bfPct }) => ({
      data,
      peso,
      massaMuscular,
      bfPct,
    }));

    // Acrescenta o ponto ATUAL no final, sem persistir. Usa a data da
    // avaliação informada pelo nutri (ou a data do dia, se não informada).
    const hoje = new Date();
    const atualPonto = {
      data: fmtData(body.dataAvaliacao) || fmtData(hoje),
      peso: resumo.pesoKg,
      massaMuscular: resumo.massaMuscularEsqueleticaKg,
      bfPct: resumo.bfPct,
    };

    // Mantém no máx. 3 pontos preservando a 1ª:
    let evolucao = [...evolucaoBanco, atualPonto];
    if (evolucao.length > 3) {
      const first = evolucao[0];
      const lastTwo = evolucao.slice(-2);
      evolucao = [first, ...lastTwo];
    }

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
    const anteriorMedidas = rotativas[rotativas.length - 1] || null;
    const anteriorMedidasSnap = anteriorMedidas ? extrairSnapshotDeEvolucao(anteriorMedidas) : null;
    // Com ponte de chaves: biceps_direito/esquerdo (salvos pelo front) entram
    // nas linhas braco_direito/esquerdo do PDF — sem mexer no layout.
    // As medidas "Antes" vêm da avaliação selecionada no front-end.
    // Sem comparação ativa, não exibe dados anteriores no PDF enviado.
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

    // Imagem do biotipo pela regra FFMI + BF%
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
        evolucaoAtual: atualPonto,
        // Data REAL da avaliação atual (a informada pelo nutri; envio não grava).
        dataAvaliacaoAtual: body.dataAvaliacao || null,
        dataAvaliacaoInicial,
      },
      nutricionista,
    });

    const buffer = await renderToBuffer(doc);

    const destino = paciente.email;
    if (!destino) {
      return NextResponse.json({ ok: false, erro: "Paciente sem e-mail cadastrado" }, { status: 400 });
    }

    const slug = slugify(paciente.nome);

    // Mesmo padrão visual do e-mail de plano alimentar / orientações /
    // lista de compras: card azul com a logo NutriCare no topo.
    const rawBase =
      process.env.NEXT_PUBLIC_APP_URL ||
      process.env.NEXTAUTH_URL ||
      (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "") ||
      req.headers.get("origin") ||
      "http://localhost:3000";
    const baseUrl = String(rawBase).replace(/\/+$/, "");
    const logoUrl = `${baseUrl}/logo-nutricare.png`;

    const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="margin:0;padding:24px;background:#eef3f8;font-family:'Segoe UI',Arial,sans-serif;">
  <div style="max-width:680px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #dbe3ec;">
    <div style="padding:24px 28px;background:linear-gradient(180deg, #3f6faa 0%, #265d99 45%, #183865 100%);color:#ffffff;text-align:center;">
      <img src="${logoUrl}" alt="NutriCare" style="display:block;margin:0 auto 10px;max-width:200px;height:auto;" />
      <div style="font-size:16px;font-weight:600;margin-top:4px;">Avaliação física enviada para download</div>
      <div style="font-size:13px;line-height:1.7;margin-top:8px;color:#dbe8f7;">
        Paciente: ${esc(paciente.nome)}
      </div>
    </div>

    <div style="margin:18px 28px 0;padding:16px 18px;border:1px solid #d7e3ef;border-radius:12px;background:#f8fbff;">
      <div style="font-size:13px;line-height:1.7;color:#334155;">
        Olá <strong>${esc(paciente.nome)}</strong>, segue em anexo sua <strong>Avaliação Física</strong>.
      </div>
    </div>

    <div style="margin:18px 28px 28px;padding:16px 18px;border-radius:12px;background:#f0fdf4;border:1px solid #bbf7d0;">
      <div style="font-size:15px;font-weight:700;color:#166534;margin-bottom:8px;">Resumo principal</div>
      <ul style="margin:0;padding-left:18px;font-size:13px;line-height:1.8;color:#166534;">
        <li>Peso: <strong>${resumo.pesoKg.toFixed(1).replace(".", ",")} kg</strong></li>
        <li>Massa muscular: <strong>${resumo.massaMuscularEsqueleticaKg.toFixed(1).replace(".", ",")} kg</strong> (${esc(resumo.classificacoes.massaMuscular.label)}; ref. ${esc(referencias.massaMuscular)})</li>
        <li>Massa livre de gordura: <strong>${resumo.massaMagraKg.toFixed(1).replace(".", ",")} kg</strong> (ref. ${esc(referencias.massaLivreGordura)})</li>
        <li>Percentual de gordura: <strong>${resumo.bfPct.toFixed(1).replace(".", ",")}%</strong> (${esc(resumo.classificacoes.gordura.label)}; ref. ${esc(referencias.gordura)})</li>
        <li>Água corporal: <strong>${resumo.pctAgua > 0 ? resumo.pctAgua.toFixed(1).replace(".", ",") + "%" : "—"}</strong> (${esc(resumo.classificacoes.agua?.label || "—")}; ref. ${esc(referencias.agua)})</li>
      </ul>
    </div>

    <div style="margin:0 28px 28px;font-size:12px;line-height:1.7;color:#64748b;">
      Em caso de dúvidas, entre em contato com seu nutricionista.<br/>
      ${esc(nutricionista.nome)} · CRN ${esc(nutricionista.crn)}
    </div>
  </div>
</body>
</html>`;

    await sendBrevoEmail({
      to: [{ email: destino, name: paciente.nome }],
      subject: `Sua Avaliação Física — ${paciente.nome}`,
      html,
      text:
        `Olá ${paciente.nome}, segue em anexo sua Avaliação Física.\n\n` +
        `Peso: ${resumo.pesoKg.toFixed(1)} kg\n` +
        `Músculo esquelético (estimado): ${resumo.massaMuscularEsqueleticaKg.toFixed(1)} kg\n` +
        `Massa livre de gordura: ${resumo.massaMagraKg.toFixed(1)} kg\n` +
        `% de Gordura: ${resumo.bfPct.toFixed(1)}%\n` +
        `Água corporal: ${resumo.pctAgua > 0 ? resumo.pctAgua.toFixed(1) + "%" : "—"}\n`,
      attachments: [{ name: `avaliacao-${slug}.pdf`, content: bufferToBase64(buffer) }],
      replyTo: nutricionista.email
        ? { email: nutricionista.email, name: nutricionista.nome }
        : undefined,
    });

    // IMPORTANTE: aqui NÃO chamamos salvarAvaliacaoHistorico.
    // O envio não persiste no histórico (regra do produto).
    return NextResponse.json({ ok: true, mensagem: "Avaliação enviada com sucesso", resumo, destino });
  } catch (e: any) {
    return NextResponse.json({ ok: false, erro: e?.message ?? "Erro desconhecido" }, { status: 500 });
  }
}

function esc(s: string) {
  return String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" } as any)[c]
  );
}
function slugify(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
