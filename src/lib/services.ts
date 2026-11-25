// Catalogue des services reconnus : logos servis par le CRM (aucun appel à un site externe).
import {
  si1password,
  siApple,
  siAsana,
  siBitwarden,
  siBrevo,
  siCalendly,
  siClickup,
  siCloudflare,
  siCpanel,
  siDigitalocean,
  siDiscord,
  siDocker,
  siDropbox,
  siElementor,
  siFacebook,
  siFigma,
  siFilezilla,
  siFirebase,
  siFramer,
  siGandi,
  siGithub,
  siGitlab,
  siGmail,
  siGodaddy,
  siGoogleads,
  siGoogleanalytics,
  siGooglecalendar,
  siGooglecloud,
  siGoogledrive,
  siGooglemaps,
  siGooglemeet,
  siGooglesearchconsole,
  siGoogletagmanager,
  siHostinger,
  siHotjar,
  siHubspot,
  siIcloud,
  siInfomaniak,
  siInstagram,
  siIonos,
  siJira,
  siLastpass,
  siLinear,
  siMailchimp,
  siMake,
  siMeta,
  siMongodb,
  siMysql,
  siNamecheap,
  siNetlify,
  siNotion,
  siOvh,
  siPaypal,
  siPinterest,
  siPlesk,
  siPostgresql,
  siPostman,
  siPrestashop,
  siRailway,
  siReddit,
  siRedis,
  siRender,
  siResend,
  siRevolut,
  siSemrush,
  siSentry,
  siShopify,
  siSnapchat,
  siSquarespace,
  siStripe,
  siSupabase,
  siTelegram,
  siTiktok,
  siTrello,
  siTypeform,
  siVercel,
  siWebflow,
  siWhatsapp,
  siWix,
  siWoocommerce,
  siWordpress,
  siX,
  siYoutube,
  siZapier,
  siZoom,
} from 'simple-icons';
import lobe_google_color from '@lobehub/icons-static-svg/icons/google-color.svg?url';
import lobe_openai from '@lobehub/icons-static-svg/icons/openai.svg?url';
import lobe_claude_color from '@lobehub/icons-static-svg/icons/claude-color.svg?url';
import lobe_anthropic from '@lobehub/icons-static-svg/icons/anthropic.svg?url';
import lobe_gemini_color from '@lobehub/icons-static-svg/icons/gemini-color.svg?url';
import lobe_openrouter_color from '@lobehub/icons-static-svg/icons/openrouter-color.svg?url';
import lobe_mistral_color from '@lobehub/icons-static-svg/icons/mistral-color.svg?url';
import lobe_perplexity_color from '@lobehub/icons-static-svg/icons/perplexity-color.svg?url';
import lobe_grok from '@lobehub/icons-static-svg/icons/grok.svg?url';
import lobe_deepseek_color from '@lobehub/icons-static-svg/icons/deepseek-color.svg?url';
import lobe_huggingface_color from '@lobehub/icons-static-svg/icons/huggingface-color.svg?url';
import lobe_replicate from '@lobehub/icons-static-svg/icons/replicate.svg?url';
import lobe_fal_color from '@lobehub/icons-static-svg/icons/fal-color.svg?url';
import lobe_midjourney from '@lobehub/icons-static-svg/icons/midjourney.svg?url';
import lobe_flux from '@lobehub/icons-static-svg/icons/flux.svg?url';
import lobe_ideogram from '@lobehub/icons-static-svg/icons/ideogram.svg?url';
import lobe_elevenlabs from '@lobehub/icons-static-svg/icons/elevenlabs.svg?url';
import lobe_runway from '@lobehub/icons-static-svg/icons/runway.svg?url';
import lobe_kling_color from '@lobehub/icons-static-svg/icons/kling-color.svg?url';
import lobe_suno from '@lobehub/icons-static-svg/icons/suno.svg?url';
import lobe_cursor from '@lobehub/icons-static-svg/icons/cursor.svg?url';
import lobe_githubcopilot from '@lobehub/icons-static-svg/icons/githubcopilot.svg?url';
import lobe_lovable_color from '@lobehub/icons-static-svg/icons/lovable-color.svg?url';
import lobe_v0 from '@lobehub/icons-static-svg/icons/v0.svg?url';
import lobe_aws_color from '@lobehub/icons-static-svg/icons/aws-color.svg?url';
import lobe_azure_color from '@lobehub/icons-static-svg/icons/azure-color.svg?url';
import lobe_microsoft_color from '@lobehub/icons-static-svg/icons/microsoft-color.svg?url';
import lobe_n8n_color from '@lobehub/icons-static-svg/icons/n8n-color.svg?url';

export type Service = {
  name: string; keywords: string[]; categorie: string; type: string;
  icon?: { path: string; hex: string }; src?: string; text?: string; color?: string;
};

export const SERVICES: Service[] = [
  { name: 'Google Ads', icon: siGoogleads, keywords: ['google ads', 'adwords', 'ads.google'], categorie: 'Publicité', type: 'google' },
  { name: 'Google Analytics', icon: siGoogleanalytics, keywords: ['google analytics', 'analytics.google', 'ga4'], categorie: 'Outils & logiciels', type: 'google' },
  { name: 'Search Console', icon: siGooglesearchconsole, keywords: ['search console', 'gsc'], categorie: 'Outils & logiciels', type: 'google' },
  { name: 'Tag Manager', icon: siGoogletagmanager, keywords: ['tag manager', 'gtm'], categorie: 'Outils & logiciels', type: 'google' },
  { name: 'Fiche Google Business', icon: siGooglemaps, keywords: ['google business', 'my business', 'gmb', 'google maps', 'business.google'], categorie: 'Outils & logiciels', type: 'google' },
  { name: 'Google Workspace', src: lobe_google_color, keywords: ['workspace', 'gsuite', 'g suite', 'admin.google'], categorie: 'Domaines & emails', type: 'email' },
  { name: 'Gmail', icon: siGmail, keywords: ['gmail', 'mail.google'], categorie: 'Domaines & emails', type: 'email' },
  { name: 'Google Drive', icon: siGoogledrive, keywords: ['google drive', 'drive.google'], categorie: 'Outils & logiciels', type: 'google' },
  { name: 'Google Agenda', icon: siGooglecalendar, keywords: ['google calendar', 'google agenda', 'calendar.google'], categorie: 'Outils & logiciels', type: 'google' },
  { name: 'Google Cloud', icon: siGooglecloud, keywords: ['google cloud', 'cloud.google', 'gcp'], categorie: 'Hébergement', type: 'api' },
  { name: 'Google Meet', icon: siGooglemeet, keywords: ['google meet', 'meet.google'], categorie: 'Outils & logiciels', type: 'google' },
  { name: 'Firebase', icon: siFirebase, keywords: ['firebase'], categorie: 'Base de données', type: 'api' },
  { name: 'Google', src: lobe_google_color, keywords: ['google'], categorie: 'Outils & logiciels', type: 'google' },
  { name: 'ChatGPT Ads Manager', src: lobe_openai, keywords: ['chatgpt ads', 'openai ads', 'ads.openai'], categorie: 'Publicité', type: 'outil' },
  { name: 'ChatGPT', src: lobe_openai, keywords: ['chatgpt', 'chat.openai'], categorie: 'Intelligence artificielle', type: 'outil' },
  { name: 'OpenAI', src: lobe_openai, keywords: ['openai', 'open ai'], categorie: 'Intelligence artificielle', type: 'api' },
  { name: 'Claude', src: lobe_claude_color, keywords: ['claude'], categorie: 'Intelligence artificielle', type: 'outil' },
  { name: 'Anthropic', src: lobe_anthropic, keywords: ['anthropic'], categorie: 'Intelligence artificielle', type: 'api' },
  { name: 'Gemini', src: lobe_gemini_color, keywords: ['gemini', 'aistudio'], categorie: 'Intelligence artificielle', type: 'api' },
  { name: 'OpenRouter', src: lobe_openrouter_color, keywords: ['openrouter'], categorie: 'Intelligence artificielle', type: 'api' },
  { name: 'Mistral', src: lobe_mistral_color, keywords: ['mistral'], categorie: 'Intelligence artificielle', type: 'api' },
  { name: 'Perplexity', src: lobe_perplexity_color, keywords: ['perplexity'], categorie: 'Intelligence artificielle', type: 'outil' },
  { name: 'Grok', src: lobe_grok, keywords: ['grok'], categorie: 'Intelligence artificielle', type: 'outil' },
  { name: 'DeepSeek', src: lobe_deepseek_color, keywords: ['deepseek'], categorie: 'Intelligence artificielle', type: 'api' },
  { name: 'Hugging Face', src: lobe_huggingface_color, keywords: ['hugging face', 'huggingface'], categorie: 'Intelligence artificielle', type: 'api' },
  { name: 'Replicate', src: lobe_replicate, keywords: ['replicate'], categorie: 'Intelligence artificielle', type: 'api' },
  { name: 'fal', src: lobe_fal_color, keywords: ['fal', 'fal.ai'], categorie: 'Intelligence artificielle', type: 'api' },
  { name: 'Midjourney', src: lobe_midjourney, keywords: ['midjourney'], categorie: 'Intelligence artificielle', type: 'outil' },
  { name: 'Flux', src: lobe_flux, keywords: ['flux', 'black forest'], categorie: 'Intelligence artificielle', type: 'api' },
  { name: 'Ideogram', src: lobe_ideogram, keywords: ['ideogram'], categorie: 'Intelligence artificielle', type: 'outil' },
  { name: 'ElevenLabs', src: lobe_elevenlabs, keywords: ['elevenlabs', 'eleven labs'], categorie: 'Intelligence artificielle', type: 'api' },
  { name: 'HeyGen', text: 'HG', color: '#6d28d9', keywords: ['heygen'], categorie: 'Intelligence artificielle', type: 'outil' },
  { name: 'Runway', src: lobe_runway, keywords: ['runway', 'runwayml'], categorie: 'Intelligence artificielle', type: 'outil' },
  { name: 'Kling', src: lobe_kling_color, keywords: ['kling'], categorie: 'Intelligence artificielle', type: 'outil' },
  { name: 'Suno', src: lobe_suno, keywords: ['suno'], categorie: 'Intelligence artificielle', type: 'outil' },
  { name: 'Cursor', src: lobe_cursor, keywords: ['cursor'], categorie: 'Intelligence artificielle', type: 'outil' },
  { name: 'GitHub Copilot', src: lobe_githubcopilot, keywords: ['copilot'], categorie: 'Intelligence artificielle', type: 'outil' },
  { name: 'Lovable', src: lobe_lovable_color, keywords: ['lovable'], categorie: 'Intelligence artificielle', type: 'outil' },
  { name: 'v0', src: lobe_v0, keywords: ['v0', 'v0.dev'], categorie: 'Intelligence artificielle', type: 'outil' },
  { name: 'GitHub', icon: siGithub, keywords: ['github'], categorie: 'Outils & logiciels', type: 'outil' },
  { name: 'GitLab', icon: siGitlab, keywords: ['gitlab'], categorie: 'Outils & logiciels', type: 'outil' },
  { name: 'Supabase', icon: siSupabase, keywords: ['supabase'], categorie: 'Base de données', type: 'api' },
  { name: 'Netlify', icon: siNetlify, keywords: ['netlify'], categorie: 'Hébergement', type: 'hebergement' },
  { name: 'Vercel', icon: siVercel, keywords: ['vercel'], categorie: 'Hébergement', type: 'hebergement' },
  { name: 'Cloudflare', icon: siCloudflare, keywords: ['cloudflare'], categorie: 'Domaines & emails', type: 'domaine' },
  { name: 'OVH', icon: siOvh, keywords: ['ovh', 'ovhcloud'], categorie: 'Hébergement', type: 'hebergement' },
  { name: 'Hostinger', icon: siHostinger, keywords: ['hostinger'], categorie: 'Hébergement', type: 'hebergement' },
  { name: 'o2switch', text: 'o2', color: '#0ea5e9', keywords: ['o2switch'], categorie: 'Hébergement', type: 'hebergement' },
  { name: 'IONOS', icon: siIonos, keywords: ['ionos', '1and1'], categorie: 'Hébergement', type: 'hebergement' },
  { name: 'Infomaniak', icon: siInfomaniak, keywords: ['infomaniak'], categorie: 'Hébergement', type: 'hebergement' },
  { name: 'Gandi', icon: siGandi, keywords: ['gandi'], categorie: 'Domaines & emails', type: 'domaine' },
  { name: 'Namecheap', icon: siNamecheap, keywords: ['namecheap'], categorie: 'Domaines & emails', type: 'domaine' },
  { name: 'GoDaddy', icon: siGodaddy, keywords: ['godaddy'], categorie: 'Domaines & emails', type: 'domaine' },
  { name: 'DigitalOcean', icon: siDigitalocean, keywords: ['digitalocean', 'digital ocean'], categorie: 'Hébergement', type: 'hebergement' },
  { name: 'Render', icon: siRender, keywords: ['render.com', 'render'], categorie: 'Hébergement', type: 'hebergement' },
  { name: 'Railway', icon: siRailway, keywords: ['railway'], categorie: 'Hébergement', type: 'hebergement' },
  { name: 'AWS', src: lobe_aws_color, keywords: ['aws', 'amazonaws', 'amazon web services'], categorie: 'Hébergement', type: 'hebergement' },
  { name: 'Azure', src: lobe_azure_color, keywords: ['azure'], categorie: 'Hébergement', type: 'hebergement' },
  { name: 'Microsoft 365', src: lobe_microsoft_color, keywords: ['microsoft', 'office 365', 'outlook', 'hotmail'], categorie: 'Domaines & emails', type: 'email' },
  { name: 'WooCommerce', icon: siWoocommerce, keywords: ['woocommerce'], categorie: 'Outils & logiciels', type: 'cms' },
  { name: 'WordPress', icon: siWordpress, keywords: ['wordpress', 'wp-admin', 'wp-login'], categorie: 'Outils & logiciels', type: 'cms' },
  { name: 'Elementor', icon: siElementor, keywords: ['elementor'], categorie: 'Outils & logiciels', type: 'cms' },
  { name: 'Shopify', icon: siShopify, keywords: ['shopify'], categorie: 'Outils & logiciels', type: 'cms' },
  { name: 'PrestaShop', icon: siPrestashop, keywords: ['prestashop'], categorie: 'Outils & logiciels', type: 'cms' },
  { name: 'Wix', icon: siWix, keywords: ['wix'], categorie: 'Outils & logiciels', type: 'cms' },
  { name: 'Webflow', icon: siWebflow, keywords: ['webflow'], categorie: 'Outils & logiciels', type: 'cms' },
  { name: 'Squarespace', icon: siSquarespace, keywords: ['squarespace'], categorie: 'Outils & logiciels', type: 'cms' },
  { name: 'Framer', icon: siFramer, keywords: ['framer'], categorie: 'Outils & logiciels', type: 'cms' },
  { name: 'cPanel', icon: siCpanel, keywords: ['cpanel'], categorie: 'Hébergement', type: 'hebergement' },
  { name: 'Plesk', icon: siPlesk, keywords: ['plesk'], categorie: 'Hébergement', type: 'hebergement' },
  { name: 'FileZilla / FTP', icon: siFilezilla, keywords: ['filezilla', 'ftp', 'sftp', 'ssh'], categorie: 'Hébergement', type: 'ftp' },
  { name: 'Docker', icon: siDocker, keywords: ['docker'], categorie: 'Outils & logiciels', type: 'outil' },
  { name: 'PostgreSQL', icon: siPostgresql, keywords: ['postgres', 'postgresql'], categorie: 'Base de données', type: 'outil' },
  { name: 'MySQL', icon: siMysql, keywords: ['mysql', 'phpmyadmin'], categorie: 'Base de données', type: 'outil' },
  { name: 'MongoDB', icon: siMongodb, keywords: ['mongodb'], categorie: 'Base de données', type: 'outil' },
  { name: 'Redis', icon: siRedis, keywords: ['redis'], categorie: 'Base de données', type: 'outil' },
  { name: 'n8n', src: lobe_n8n_color, keywords: ['n8n'], categorie: 'Outils & logiciels', type: 'outil' },
  { name: 'Make', icon: siMake, keywords: ['make.com', 'integromat'], categorie: 'Outils & logiciels', type: 'outil' },
  { name: 'Zapier', icon: siZapier, keywords: ['zapier'], categorie: 'Outils & logiciels', type: 'outil' },
  { name: 'Figma', icon: siFigma, keywords: ['figma'], categorie: 'Outils & logiciels', type: 'outil' },
  { name: 'Canva', text: 'Ca', color: '#00a9b5', keywords: ['canva'], categorie: 'Outils & logiciels', type: 'outil' },
  { name: 'Adobe', text: 'Ad', color: '#e1251b', keywords: ['adobe', 'photoshop', 'illustrator'], categorie: 'Outils & logiciels', type: 'outil' },
  { name: 'CapCut', text: 'CC', color: '#111827', keywords: ['capcut'], categorie: 'Outils & logiciels', type: 'outil' },
  { name: 'Notion', icon: siNotion, keywords: ['notion'], categorie: 'Outils & logiciels', type: 'outil' },
  { name: 'Slack', text: 'Sl', color: '#4a154b', keywords: ['slack'], categorie: 'Outils & logiciels', type: 'outil' },
  { name: 'Discord', icon: siDiscord, keywords: ['discord'], categorie: 'Outils & logiciels', type: 'outil' },
  { name: 'Zoom', icon: siZoom, keywords: ['zoom'], categorie: 'Outils & logiciels', type: 'outil' },
  { name: 'Trello', icon: siTrello, keywords: ['trello'], categorie: 'Outils & logiciels', type: 'outil' },
  { name: 'Asana', icon: siAsana, keywords: ['asana'], categorie: 'Outils & logiciels', type: 'outil' },
  { name: 'ClickUp', icon: siClickup, keywords: ['clickup'], categorie: 'Outils & logiciels', type: 'outil' },
  { name: 'Linear', icon: siLinear, keywords: ['linear.app'], categorie: 'Outils & logiciels', type: 'outil' },
  { name: 'Jira', icon: siJira, keywords: ['jira', 'atlassian'], categorie: 'Outils & logiciels', type: 'outil' },
  { name: 'Calendly', icon: siCalendly, keywords: ['calendly'], categorie: 'Outils & logiciels', type: 'outil' },
  { name: 'Typeform', icon: siTypeform, keywords: ['typeform'], categorie: 'Outils & logiciels', type: 'outil' },
  { name: 'HubSpot', icon: siHubspot, keywords: ['hubspot'], categorie: 'Outils & logiciels', type: 'outil' },
  { name: 'Salesforce', text: 'SF', color: '#0176d3', keywords: ['salesforce'], categorie: 'Outils & logiciels', type: 'outil' },
  { name: 'Brevo', icon: siBrevo, keywords: ['brevo', 'sendinblue'], categorie: 'Domaines & emails', type: 'outil' },
  { name: 'Mailchimp', icon: siMailchimp, keywords: ['mailchimp'], categorie: 'Domaines & emails', type: 'outil' },
  { name: 'Resend', icon: siResend, keywords: ['resend'], categorie: 'Domaines & emails', type: 'api' },
  { name: 'SendGrid', text: 'SG', color: '#1a82e2', keywords: ['sendgrid'], categorie: 'Domaines & emails', type: 'api' },
  { name: 'Twilio', text: 'Tw', color: '#f22f46', keywords: ['twilio'], categorie: 'Outils & logiciels', type: 'api' },
  { name: 'Stripe', icon: siStripe, keywords: ['stripe'], categorie: 'Outils & logiciels', type: 'outil' },
  { name: 'PayPal', icon: siPaypal, keywords: ['paypal'], categorie: 'Outils & logiciels', type: 'outil' },
  { name: 'Qonto', text: 'Qo', color: '#1d1d1b', keywords: ['qonto'], categorie: 'Outils & logiciels', type: 'outil' },
  { name: 'Revolut', icon: siRevolut, keywords: ['revolut'], categorie: 'Outils & logiciels', type: 'outil' },
  { name: 'Semrush', icon: siSemrush, keywords: ['semrush'], categorie: 'Outils & logiciels', type: 'outil' },
  { name: 'Ahrefs', text: 'Ah', color: '#ff8800', keywords: ['ahrefs'], categorie: 'Outils & logiciels', type: 'outil' },
  { name: 'Hotjar', icon: siHotjar, keywords: ['hotjar'], categorie: 'Outils & logiciels', type: 'outil' },
  { name: 'Sentry', icon: siSentry, keywords: ['sentry'], categorie: 'Outils & logiciels', type: 'outil' },
  { name: 'Meta Ads', icon: siMeta, keywords: ['meta', 'business.facebook', 'facebook ads'], categorie: 'Publicité', type: 'reseau_social' },
  { name: 'Facebook', icon: siFacebook, keywords: ['facebook'], categorie: 'Publicité', type: 'reseau_social' },
  { name: 'Instagram', icon: siInstagram, keywords: ['instagram'], categorie: 'Publicité', type: 'reseau_social' },
  { name: 'LinkedIn', text: 'in', color: '#0a66c2', keywords: ['linkedin'], categorie: 'Publicité', type: 'reseau_social' },
  { name: 'TikTok', icon: siTiktok, keywords: ['tiktok'], categorie: 'Publicité', type: 'reseau_social' },
  { name: 'YouTube', icon: siYoutube, keywords: ['youtube'], categorie: 'Publicité', type: 'reseau_social' },
  { name: 'X (Twitter)', icon: siX, keywords: ['twitter', 'x.com'], categorie: 'Publicité', type: 'reseau_social' },
  { name: 'Pinterest', icon: siPinterest, keywords: ['pinterest'], categorie: 'Publicité', type: 'reseau_social' },
  { name: 'Snapchat', icon: siSnapchat, keywords: ['snapchat'], categorie: 'Publicité', type: 'reseau_social' },
  { name: 'WhatsApp', icon: siWhatsapp, keywords: ['whatsapp'], categorie: 'Outils & logiciels', type: 'reseau_social' },
  { name: 'Telegram', icon: siTelegram, keywords: ['telegram'], categorie: 'Outils & logiciels', type: 'reseau_social' },
  { name: 'Reddit', icon: siReddit, keywords: ['reddit'], categorie: 'Publicité', type: 'reseau_social' },
  { name: 'Apple', icon: siApple, keywords: ['apple', 'app store'], categorie: 'Outils & logiciels', type: 'outil' },
  { name: 'iCloud', icon: siIcloud, keywords: ['icloud'], categorie: 'Domaines & emails', type: 'email' },
  { name: 'Dropbox', icon: siDropbox, keywords: ['dropbox'], categorie: 'Outils & logiciels', type: 'outil' },
  { name: 'Bitwarden', icon: siBitwarden, keywords: ['bitwarden'], categorie: 'Outils & logiciels', type: 'outil' },
  { name: '1Password', icon: si1password, keywords: ['1password'], categorie: 'Outils & logiciels', type: 'outil' },
  { name: 'LastPass', icon: siLastpass, keywords: ['lastpass'], categorie: 'Outils & logiciels', type: 'outil' },
  { name: 'Postman', icon: siPostman, keywords: ['postman'], categorie: 'Outils & logiciels', type: 'outil' },
];

const normalize = (s: string) => ` ${s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()} `;

// Mot-clé le plus long d'abord : « google ads » l'emporte sur « google ».
const INDEX = SERVICES.flatMap(s => [s.name, ...s.keywords].map(k => ({ key: normalize(k), service: s })))
  .sort((a, b) => b.key.length - a.key.length);

/** Reconnaît le service à partir de textes donnés par ordre de priorité (nom, lien, type…). */
export function detectService(...texts: (string | null | undefined)[]): Service | null {
  for (const text of texts) {
    if (!text) continue;
    const hay = normalize(text);
    const hit = INDEX.find(e => hay.includes(e.key));
    if (hit) return hit.service;
  }
  return null;
}
