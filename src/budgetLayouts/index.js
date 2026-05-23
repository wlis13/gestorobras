import { generateHtmlPdfFromLayout } from './htmlPdfEngine';

export const BUDGET_LAYOUTS = [
  {
    id: 'modern',
    title: 'Corporativo Moderno',
    colors: ['#0D347C', '#C8A24B'],
    description: 'Epóxi e obras grandes',
    template: require('./modern/corporativoModerno.html'),
    templateFileName: 'corporativoModerno.html',
  },
  {
    id: 'premium',
    title: 'Minimalista Premium',
    colors: ['#FFFFFF', '#1F2933'],
    description: 'Microcimento e interiores',
    template: require('./premium/minimalistaPremium.html'),
    templateFileName: 'minimalistaPremium.html',
  },
  {
    id: 'industrial',
    title: 'Técnico Industrial',
    colors: ['#263238', '#00A6A6'],
    description: 'Pavimentos técnicos',
    template: require('./industrial/tecnicoIndustrial.html'),
    templateFileName: 'tecnicoIndustrial.html',
  },
  {
    id: 'commercial',
    title: 'Comercial Elegante',
    colors: ['#3158A6', '#F2B84B'],
    description: 'Proposta comercial',
    template: require('./commercial/comercialElegante.html'),
    templateFileName: 'comercialElegante.html',
  },
  {
    id: 'mobile',
    title: 'Clean Mobile First',
    colors: ['#F8FAFC', '#0F766E'],
    description: 'Leitura no telemóvel',
    template: require('./mobile/CleanMobileFirst.html'),
    templateFileName: 'CleanMobileFirst.html',
  },
];

const LAYOUT_ALIASES = {
  padrao: 'modern',
  'bss-blue': 'modern',
  corporativo: 'modern',
  minimalista: 'premium',
  tecnico: 'industrial',
  comercial: 'commercial',
};

export const generateBudgetPdfForLayout = (layoutId, form) => {
  const resolvedId = LAYOUT_ALIASES[layoutId] || layoutId;
  const layout = BUDGET_LAYOUTS.find((item) => item.id === resolvedId) || BUDGET_LAYOUTS[0];
  return generateHtmlPdfFromLayout(form, layout);
};
