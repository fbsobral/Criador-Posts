import Link from 'next/link';
import { and, eq } from 'drizzle-orm';
import { db } from '@/db';
import { colorPalettes } from '@/db/schema';
import { getBrandSettings, getCtx } from '@/lib/ctx';
import { saveAiProfile, saveSettings } from '@/lib/actions';
import { GLOBAL_PRESETS } from '@/lib/themes';
import { PostPreview } from '../post-preview';
import { AvatarField } from './avatar-field';
import { PageHead } from '../ui';

export const metadata = { title: 'Configurações' };

export default async function SettingsPage() {
  const c = (await getCtx())!;
  const s = (await getBrandSettings(c.brandId))!;
  const saved = await db.select().from(colorPalettes).where(and(eq(colorPalettes.brandId, c.brandId), eq(colorPalettes.editor, 'carrossel'))).orderBy(colorPalettes.name);
  const same = (t: unknown) => !!s.style && JSON.stringify(t) === JSON.stringify(s.style.theme);
  const savedMatch = saved.find((p) => same(p.theme));
  const current = savedMatch ? `p:${savedMatch.id}` : (GLOBAL_PRESETS.find((p) => same(p.theme))?.name ?? 'Original');
  const ro = !c.isBrandAdmin;

  const options = [
    ...GLOBAL_PRESETS.map((p) => ({ value: p.name, label: p.name, theme: p.theme })),
    ...saved.map((p) => ({ value: `p:${p.id}`, label: p.name, theme: p.theme })),
  ];
  const active = options.find((o) => o.value === current)?.theme ?? GLOBAL_PRESETS[0].theme;

  return (
    <div className="page">
      <PageHead title="Configurações" description={<>Padrões aplicados aos <b>novos</b> posts de {c.brandName}.{ro && ' Apenas administradores da marca podem editar.'}</>} />

      <div className="settings">
        <form action={saveSettings} className="card-surface form-card">
          <h2>Perfil e cabeçalho</h2>
          <AvatarField initialUrl={s.avatarUrl} disabled={ro} />
          <label className="field">Nome<input name="displayName" defaultValue={s.displayName} disabled={ro} /></label>
          <details className="adv">
            <summary>Cabeçalho do post <small className="muted">(tema e ano que aparecem acima do perfil)</small></summary>
            <div className="two">
              <label className="field">Tema (acima do perfil)<input name="topic" defaultValue={s.topic} disabled={ro} /></label>
              <label className="field">Ano<input name="year" defaultValue={s.year} disabled={ro} /></label>
            </div>
          </details>

          <h2 style={{ marginTop: 6 }}>Contas por rede</h2>
          <p className="muted" style={{ marginTop: -10 }}>O @ de cada perfil. Na hora de baixar um post, você escolhe qual conta usar, ou baixa todas de uma vez.</p>
          <div className="two">
            <label className="field">Instagram<input name="instagram" defaultValue={s.instagram} disabled={ro} placeholder="@suamarca" /></label>
            <label className="field">TikTok<input name="tiktok" defaultValue={s.tiktok} disabled={ro} placeholder="@suamarca" /></label>
            <label className="field">X (Twitter)<input name="x" defaultValue={s.x} disabled={ro} placeholder="@suamarca" /></label>
          </div>

          <h2 style={{ marginTop: 6 }}>Cores padrão</h2>
          <div className="swatches">
            {options.map((o) => (
              <label className="sw-opt" key={o.value}>
                <input type="radio" name="colors" value={o.value} defaultChecked={o.value === current} disabled={ro} />
                <span className="sw" style={{ background: o.theme.bg, color: o.theme.title }}>Aa<i style={{ background: o.theme.marker }} /></span>
                <span>{o.label}</span>
              </label>
            ))}
          </div>
          {!ro && <div><button className="btn primary">Salvar alterações</button></div>}
        </form>

        <form action={saveAiProfile} className="card-surface form-card" style={{ gridColumn: '1' }}>
          <h2>Identidade da marca para a IA</h2>
          <p className="muted" style={{ marginTop: -10 }}>Quanto melhor você descrever, mais os posts gerados soam como a sua marca. Isso é usado em toda geração em <b>Gerar com IA</b>.</p>
          <label className="field">O que a organização faz<textarea name="aiAbout" defaultValue={s.aiAbout} disabled={ro} rows={6} maxLength={3000} placeholder={'Descreva com detalhes: o que vocês vendem ou fazem, para quem, o que os diferencia e sobre quais temas querem ser referência. Também o que a organização NÃO faz. Os assuntos, as personas e todo o conteúdo gerado partem daqui.'} /></label>
          <label className="field">Tom de voz<textarea name="aiVoice" defaultValue={s.aiVoice} disabled={ro} rows={2} placeholder="Ex.: direto, didático, sem jargão, um pouco irônico" /></label>
          <details className="adv">
            <summary>Ajustes avançados da IA <small className="muted">(nicho, público ideal, regras, convites, imagens e exemplos)</small></summary>
          <label className="field">Nicho (em uma frase)<textarea name="aiNiche" defaultValue={s.aiNiche} disabled={ro} rows={2} placeholder="Ex.: educação financeira para quem quer sair das dívidas" /></label>
          <label className="field">Público ideal (ICP)<textarea name="personaIcp" defaultValue={s.personaIcp || s.aiAudience} disabled={ro} rows={5} maxLength={4000} placeholder="Ex.: brasileiros de 25 a 45 anos, renda de R$ 4 a 12 mil, sem formação em finanças, que querem investir melhor mas se sentem perdidos com o jargão. Consomem conteúdo no Instagram e YouTube." />
            <small className="muted">É o <b>mesmo ICP</b> usado em <Link href="/admin/personas"><b>Personas</b></Link> e em Assuntos: o que você escrever aqui aparece lá, e o contrário também. Também orienta todos os textos gerados.</small>
          </label>
          <label className="field">Regras (o que sempre ou nunca fazer)<textarea name="aiRules" defaultValue={s.aiRules} disabled={ro} rows={3} placeholder={'Ex.: nunca prometer ganho garantido; sempre explicar siglas; não usar emojis'} /></label>
          <label className="field">Chamada para ação (CTA) padrão e canais de contato<textarea name="aiCta" defaultValue={s.aiCta} disabled={ro} rows={3} maxLength={600} placeholder={'Ex.: Empresas: falar com a gente pelo WhatsApp (11) 4000-0000. Quem quer ser voluntário: formulário no link da bio. Jovens: mandar mensagem no direct.'} />
            <small className="muted">Diga por onde cada público fala com vocês. A IA só cita um canal (direct, WhatsApp, link na bio, site) se ele estiver aqui; sem canal, a chamada sai sem canal (&quot;fale com a gente&quot;). Quando o post nasce de uma ideia, a CTA da ideia diz <b>a ação</b> e este campo diz <b>por onde</b>.</small>
          </label>
          <h2 style={{ marginTop: 6 }}>Briefing de imagens (Nano Banana)</h2>
          <p className="muted" style={{ marginTop: -10 }}>Funciona como o tom de voz dos textos: a identidade visual da marca, usada em <b>toda</b> imagem gerada. Cada post pode ter um briefing próprio, que é somado a este (o do post prevalece em caso de conflito).</p>
          <label className="field">Briefing visual da marca<textarea name="aiImageStyle" defaultValue={s.aiImageStyle} disabled={ro} rows={5} maxLength={1500} placeholder={'Ex.: fotografia editorial realista, luz natural, tons quentes (âmbar, terracota, bege), pouca profundidade de campo, composição limpa com espaço para texto. Evitar: pessoas identificáveis, bandeiras, dinheiro vivo, estilo cartoon.'} /></label>
          <label className="field">Regras das legendas<textarea name="aiCaptionRules" defaultValue={s.aiCaptionRules} disabled={ro} rows={3} maxLength={800} placeholder={'Ex.: sempre terminar com a pergunta "E você?"; 5 hashtags, sendo #educacaofinanceira a primeira; sem emojis; no máximo 600 caracteres.'} /></label>
          <label className="field">Exemplos de posts que você gostou<textarea name="aiExamples" defaultValue={s.aiExamples} disabled={ro} rows={5} placeholder="Cole 2 ou 3 posts da marca (só o texto). A IA imita o estilo." /></label>
          </details>
          {!ro && <div><button className="btn primary">Salvar identidade</button></div>}
        </form>

        <aside className="card-surface sticky-preview">
          <h2>Prévia</h2>
          <p className="muted">Como um novo post começa.</p>
          <div className="pvbox">
            <PostPreview editor="carrossel" theme={active} colors={null} text={`<h2>${s.topic || 'Título do seu post'}</h2><p>${s.displayName} ${s.instagram || s.tiktok || s.x}</p>`} />
          </div>
        </aside>
      </div>
    </div>
  );
}
