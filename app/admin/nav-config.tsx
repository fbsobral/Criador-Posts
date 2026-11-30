import { IconBell, IconBoard, IconChat, IconShield, IconBulb, IconHome, IconImage, IconMap, IconNewsletter, IconPosts, IconSettings, IconTarget, IconTemplates, IconUsers, IconVideo } from '../icons';

export type NavItem = { /** só o super-admin vê */ adminOnly?: boolean; href: string; label: string; icon: React.ReactNode; exclude?: string[]; /** outros caminhos que também deixam este item ativo */ also?: string[]; /** aparece na barra fixa do celular */ primary?: boolean; /** rótulo curto da barra do celular */ short?: string; /** ativo só no caminho exato (o Início) */ exact?: boolean };
export type NavGroup = { label: string; items: NavItem[] };

/** Menu do admin, na ordem do trabalho: começar pelo Início, planejar (temas e ideias), criar (posts, roteiros, artigos) e, por fim, marca e produção. Uma única fonte para a barra lateral (desktop) e para a barra + folha "Menu" (celular). */
export const NAV: NavGroup[] = [
  { label: 'Começar', items: [
    { href: '/admin/chat', label: 'Chat', short: 'Chat', icon: <IconChat />, primary: true },
    { href: '/admin', label: 'Início', icon: <IconHome />, exact: true, primary: true },
    { href: '/admin/novidades', label: 'Novidades', icon: <IconBell /> },
  ] },
  { label: '1 · Planejar', items: [
    { href: '/admin/territorios', label: 'Territórios', short: 'Temas', icon: <IconMap /> },
    { href: '/admin/ideias', label: 'Ideias', short: 'Ideias', icon: <IconBulb />, primary: true },
    { href: '/admin/personas', label: 'Personas', icon: <IconTarget /> },
  ] },
  { label: '2 · Criar', items: [
    { href: '/admin/posts', label: 'Posts de imagem', short: 'Posts', icon: <IconPosts />, also: ['/admin/gerar'], primary: true },
    { href: '/admin/videos', label: 'Roteiros de vídeo', short: 'Roteiros', icon: <IconVideo />, exclude: ['/admin/videos/esteira'] },
    { href: '/admin/substack', label: 'Artigos no Substack', short: 'Artigos', icon: <IconNewsletter /> },
  ] },
  { label: 'Produção e marca', items: [
    { href: '/admin/videos/esteira', label: 'Esteira de produção', icon: <IconBoard /> },
    { href: '/admin/templates', label: 'Templates', icon: <IconTemplates /> },
    { href: '/admin/galeria', label: 'Imagens', icon: <IconImage /> },
    { href: '/admin/configuracoes', label: 'Configurações', icon: <IconSettings /> },
    { href: '/admin/usuarios', label: 'Usuários', icon: <IconUsers /> },
    { href: '/admin/plataforma', label: 'Administração', icon: <IconShield />, adminOnly: true },
  ] },
];

export const isActive = (path: string, it: Pick<NavItem, 'href' | 'exclude' | 'also' | 'exact'>) => (it.exact ? path === it.href : (path.startsWith(it.href) || (it.also ?? []).some((x) => path.startsWith(x))) && !(it.exclude ?? []).some((x) => path.startsWith(x)));

/** O menu que esta pessoa enxerga (itens só do super-admin saem para os demais). */
export const navFor = (isPlatformAdmin: boolean): NavGroup[] => NAV.map((g) => ({ ...g, items: g.items.filter((i) => !i.adminOnly || isPlatformAdmin) }));
