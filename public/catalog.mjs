// One set of host rules for the Chrome runner, settings, and reports.
// The fourth field associates a more specific rule with a home screen switch.
const groups = {
  'Карты и доставка': [
    [
      'ymaps',
      'Яндекс Карты',
      'api-maps.yandex.ru api-maps.yandex.com maps.yandex.ru maps.yandex.com maps.yandex.net maps.yandex.st geocode-maps.yandex.ru ymaps.ru',
      'yandex',
    ],
    [
      'gmaps',
      'Google Maps',
      'maps.googleapis.com maps.gstatic.com maps.google.com maps.google.ru maps.app.goo.gl mapsplatform.googleapis.com places.googleapis.com',
      'google',
    ],
    ['dgis', '2ГИС', '2gis.ru 2gis.com 2gis.kz 2gis.ae 2gis.dev', '', 'дубльгис 2gis'],
    ['osm', 'OpenStreetMap', 'openstreetmap.org osm.org'],
    ['mapbox', 'Mapbox', 'mapbox.com mapbox.cn'],
    ['maptiler', 'MapTiler', 'maptiler.com'],
    ['here', 'HERE', 'here.com hereapi.com'],
    ['dadata', 'DaData', 'dadata.ru'],
    ['cdek', 'СДЭК', 'cdek.ru cdek.com cdek.delivery'],
    ['boxberry', 'Boxberry', 'boxberry.ru'],
    ['postru', 'Почта России', 'pochta.ru russianpost.ru'],
    ['dellin', 'Деловые Линии', 'dellin.ru'],
  ],
  'Аналитика и реклама': [
    [
      'metrika',
      'Яндекс Метрика',
      'mc.yandex.ru mc.yandex.com mc.yandex.by mc.yandex.kz metrika.yandex.ru metrica.yandex.com',
      'yandex',
      'метрика metrika',
    ],
    ['yads', 'Яндекс Директ', 'an.yandex.ru yandexadexchange.net direct.yandex.ru', 'yandex', 'рся реклама'],
    [
      'ga',
      'Google Analytics',
      'google-analytics.com analytics.google.com analytics.google.ru',
      'google',
      'аналитика GA4',
    ],
    ['gtm', 'Google Tag Manager', 'googletagmanager.com tagmanager.google.com', 'google', 'gtm'],
    [
      'gads',
      'Google Ads',
      'googleadservices.com googlesyndication.com doubleclick.net googletagservices.com ads.google.com',
      'google',
      'adsense',
    ],
    ['cfstats', 'Cloudflare Web Analytics', 'cloudflareinsights.com', 'cloudflare'],
    ['vkads', 'VK Реклама', 'ads.vk.com ads.vk.ru ads.mail.ru mytarget.ru target.my.com'],
    ['mailstats', 'Рейтинг Mail.ru', 'top.mail.ru top-fwz1.mail.ru'],
    ['liveinternet', 'LiveInternet', 'liveinternet.ru'],
    ['roistat', 'Roistat', 'roistat.com'],
    ['calltouch', 'Calltouch', 'calltouch.ru calltouch.net'],
    ['mindbox', 'Mindbox', 'mindbox.ru'],
    ['clarity', 'Microsoft Clarity', 'clarity.ms'],
    ['hotjar', 'Hotjar', 'hotjar.com hotjar.io'],
    ['amplitude', 'Amplitude', 'amplitude.com'],
    ['mixpanel', 'Mixpanel', 'mixpanel.com mxpnl.com'],
    ['posthog', 'PostHog', 'posthog.com posthog.net'],
    ['segment', 'Segment', 'segment.com segment.io'],
    ['plausible', 'Plausible', 'plausible.io'],
    ['matomo', 'Matomo Cloud', 'matomo.cloud'],
    ['fathom', 'Fathom Analytics', 'usefathom.com'],
    ['criteo', 'Criteo', 'criteo.com criteo.net'],
  ],
  'CDN и шрифты': [
    [
      'fonts',
      'Google Fonts',
      'fonts.googleapis.com fonts.gstatic.com fonts.google.com googlefonts.com',
      'google',
      'шрифты',
    ],
    ['adobefonts', 'Adobe Fonts', 'typekit.net typekit.com fonts.adobe.com'],
    ['fontawesome', 'Font Awesome', 'fontawesome.com fontawesome.io'],
    ['bunny', 'Bunny CDN', 'b-cdn.net bunny.net'],
    ['jsdelivr', 'jsDelivr', 'jsdelivr.net jsdelivr.com'],
    ['unpkg', 'UNPKG', 'unpkg.com'],
    ['cdnjs', 'cdnjs', 'cdnjs.cloudflare.com', 'cloudflare'],
    ['jquery', 'jQuery CDN', 'code.jquery.com'],
    ['bootstrap', 'Bootstrap CDN', 'bootstrapcdn.com getbootstrap.com'],
    ['tailwind', 'Tailwind Play CDN', 'cdn.tailwindcss.com'],
    ['fastly', 'Fastly', 'fastly.net fastlylb.net fastly-edge.com'],
    ['akamai', 'Akamai', 'akamai.net akamaiedge.net akamaized.net akamaihd.net edgesuite.net edgekey.net'],
    ['cloudfront', 'Amazon CloudFront', 'cloudfront.net'],
    ['azurecdn', 'Azure CDN', 'azureedge.net'],
    ['cloudinary', 'Cloudinary', 'cloudinary.com'],
    ['imgix', 'Imgix', 'imgix.net'],
    ['imagekit', 'ImageKit', 'imagekit.io'],
    ['yastatic', 'Яндекс Статика', 'yastatic.net yandex.st', 'yandex'],
    ['gstatic', 'Google Static', 'gstatic.com', 'google'],
    ['cfimages', 'Cloudflare Images', 'imagedelivery.net', 'cloudflare'],
  ],
  'Вход и защита': [
    ['turnstile', 'Cloudflare Turnstile', 'challenges.cloudflare.com', 'cloudflare', 'капча captcha'],
    [
      'smartcaptcha',
      'Яндекс SmartCaptcha',
      'smartcaptcha.yandexcloud.net smartcaptcha.cloud.yandex.ru smartcaptcha.yandex.ru',
      'yandex',
      'капча',
    ],
    ['hcaptcha', 'hCaptcha', 'hcaptcha.com', '', 'капча'],
    [
      'recaptcha',
      'reCAPTCHA',
      'recaptcha.net recaptcha.google.com recaptchaenterprise.googleapis.com',
      'google',
      'капча',
    ],
    ['yid', 'Яндекс ID', 'passport.yandex.ru passport.yandex.com oauth.yandex.ru oauth.yandex.com', 'yandex'],
    ['gid', 'Google Accounts', 'accounts.google.com oauth2.googleapis.com', 'google'],
    ['vkid', 'VK ID', 'id.vk.com id.vk.ru oauth.vk.com'],
    ['appleid', 'Apple ID', 'appleid.apple.com appleid.cdn-apple.com'],
    ['msid', 'Microsoft Identity', 'login.microsoftonline.com login.live.com msauth.net msftauth.net'],
    ['auth0', 'Auth0', 'auth0.com'],
    ['clerk', 'Clerk', 'clerk.com clerk.dev clerk.accounts.dev'],
    ['okta', 'Okta', 'okta.com oktacdn.com'],
  ],
  Оплата: [
    ['yookassa', 'ЮKassa', 'yookassa.ru yoomoney.ru', '', 'юкасса юмани платежи'],
    ['cloudpayments', 'CloudPayments', 'cloudpayments.ru cloudpayments.kz'],
    ['robokassa', 'Robokassa', 'robokassa.ru robokassa.com'],
    ['tpay', 'Т-Банк Эквайринг', 'securepay.tinkoff.ru securepay.tbank.ru pay.tbank.ru', '', 'тинькофф'],
    ['sberpay', 'Сбербанк Эквайринг', 'securepayments.sberbank.ru 3dsec.sberbank.ru'],
    ['ypay', 'Яндекс Пэй', 'pay.yandex.ru', 'yandex', 'pay'],
    ['sbp', 'СБП', 'qr.nspk.ru sbp.nspk.ru'],
    ['dolyame', 'Долями', 'dolyame.ru'],
    ['stripe', 'Stripe', 'stripe.com stripe.network stripecdn.com'],
    ['paypal', 'PayPal', 'paypal.com paypalobjects.com'],
    ['adyen', 'Adyen', 'adyen.com adyenpayments.com'],
    ['paddle', 'Paddle', 'paddle.com paddle.net'],
    ['checkoutcom', 'Checkout.com', 'checkout.com'],
  ],
  'Видео и музыка': [
    [
      'youtube',
      'YouTube',
      'youtube.com youtu.be ytimg.com youtube-nocookie.com googlevideo.com youtube.googleapis.com youtubei.googleapis.com',
      '',
      'ютуб',
    ],
    ['rutube', 'RUTUBE', 'rutube.ru rutubelist.ru'],
    ['vkvideo', 'VK Видео', 'vkvideo.ru vkvideo.com'],
    ['vimeo', 'Vimeo', 'vimeo.com vimeocdn.com'],
    ['wistia', 'Wistia', 'wistia.com wistia.net'],
    ['mux', 'Mux', 'mux.com mux.dev'],
    ['kinescope', 'Kinescope', 'kinescope.io'],
    ['twitch', 'Twitch', 'twitch.tv ttvnw.net jtvnw.net twitchcdn.net'],
    ['cfstream', 'Cloudflare Stream', 'cloudflarestream.com videodelivery.net', 'cloudflare'],
    ['spotify', 'Spotify', 'spotify.com scdn.co spotifycdn.com'],
    ['soundcloud', 'SoundCloud', 'soundcloud.com sndcdn.com'],
    ['ymusic', 'Яндекс Музыка', 'music.yandex.ru music.yandex.com', 'yandex'],
  ],
  'Соцсети и мессенджеры': [
    ['vk', 'ВКонтакте', 'vk.com vk.ru vk.me vkuseraudio.net userapi.com vk-cdn.net vkuser.net', '', 'вк'],
    ['okru', 'Одноклассники', 'ok.ru odnoklassniki.ru mycdn.me'],
    ['tg', 'Telegram', 'telegram.org t.me telegram.me telesco.pe', '', 'телеграм'],
    ['whatsapp', 'WhatsApp', 'whatsapp.com whatsapp.net wa.me'],
    ['discord', 'Discord', 'discord.com discordapp.com discord.gg discordapp.net'],
    ['viber', 'Viber', 'viber.com'],
    ['maxru', 'MAX', 'max.ru'],
    ['instagram', 'Instagram', 'instagram.com cdninstagram.com'],
    ['facebook', 'Facebook', 'facebook.com facebook.net fbcdn.net fb.com'],
    ['twitter', 'X / Twitter', 'x.com twitter.com twimg.com t.co'],
    ['tiktok', 'TikTok', 'tiktok.com tiktokcdn.com tiktokv.com'],
    ['pinterest', 'Pinterest', 'pinterest.com pinimg.com pin.it'],
    ['linkedin', 'LinkedIn', 'linkedin.com licdn.com'],
    ['reddit', 'Reddit', 'reddit.com redd.it redditstatic.com redditmedia.com'],
    ['dzen', 'Дзен', 'dzen.ru'],
  ],
  'Поддержка и CRM': [
    ['jivo', 'Jivo', 'jivosite.com jivo.ru jivochat.com'],
    ['carrot', 'Carrot quest', 'carrotquest.io'],
    ['usedesk', 'Usedesk', 'usedesk.ru usedesk.com'],
    ['chatra', 'Chatra', 'chatra.io'],
    ['bitrix', 'Битрикс24', 'bitrix24.ru bitrix24.com bitrix24.site bitrix24.net bitrix.info'],
    ['amocrm', 'amoCRM', 'amocrm.ru amocrm.com'],
    ['unisender', 'UniSender', 'unisender.com'],
    ['intercom', 'Intercom', 'intercom.io intercom.com intercomcdn.com'],
    ['crisp', 'Crisp', 'crisp.chat'],
    ['zendesk', 'Zendesk', 'zendesk.com zdassets.com zopim.com'],
    ['hubspot', 'HubSpot', 'hubspot.com hsforms.com hs-scripts.com hs-analytics.net hsforms.net'],
    ['tawk', 'Tawk.to', 'tawk.to'],
    ['freshdesk', 'Freshdesk', 'freshdesk.com freshchat.com'],
    ['mailchimp', 'Mailchimp', 'mailchimp.com list-manage.com mailchimpapp.com'],
    ['typeform', 'Typeform', 'typeform.com'],
  ],
  'Облака и хостинг': [
    ['ycloud', 'Yandex Cloud', 'yandexcloud.net cloud.yandex.ru cloud.yandex.com', 'yandex'],
    [
      'gcloud',
      'Google Cloud',
      'cloud.google.com storage.googleapis.com run.app cloudfunctions.net',
      'google',
    ],
    [
      'firebase',
      'Firebase',
      'firebaseapp.com firebaseio.com firebasedatabase.app web.app firebase.com firebase.google.com firebasestorage.googleapis.com firestore.googleapis.com',
      'google',
    ],
    ['cfworkers', 'Cloudflare Workers', 'workers.dev', 'cloudflare'],
    ['cfpages', 'Cloudflare Pages', 'pages.dev', 'cloudflare'],
    ['cfr2', 'Cloudflare R2', 'r2.dev r2.cloudflarestorage.com', 'cloudflare'],
    ['aws', 'Amazon Web Services', 'amazonaws.com aws.amazon.com amplifyapp.com'],
    ['azure', 'Microsoft Azure', 'azure.com azurewebsites.net windows.net azurefd.net'],
    ['vercel', 'Vercel', 'vercel.app vercel.com vercel-insights.com vercel-storage.com'],
    ['netlify', 'Netlify', 'netlify.app netlify.com'],
    ['supabase', 'Supabase', 'supabase.co supabase.com'],
    ['digitalocean', 'DigitalOcean', 'digitaloceanspaces.com ondigitalocean.app digitalocean.com'],
    ['heroku', 'Heroku', 'herokuapp.com heroku.com'],
    ['render', 'Render', 'onrender.com render.com'],
    ['railway', 'Railway', 'railway.app railway.com'],
    ['tilda', 'Tilda', 'tilda.ws tilda.cc tildacdn.com tildacdn.net tildacdn.info tildacdn.one tildacdn.pro'],
    ['wordpress', 'WordPress.com', 'wordpress.com wp.com gravatar.com'],
    ['wix', 'Wix', 'wix.com wixsite.com wixstatic.com parastorage.com'],
    ['shopify', 'Shopify', 'shopify.com myshopify.com shopifycdn.com'],
    ['webflow', 'Webflow', 'webflow.io webflow.com website-files.com'],
  ],
  'Разработка и мониторинг': [
    ['github', 'GitHub', 'github.com github.io githubassets.com githubusercontent.com'],
    ['gitlab', 'GitLab', 'gitlab.com gitlab.io'],
    ['bitbucket', 'Bitbucket', 'bitbucket.org'],
    ['npmjs', 'npm', 'npmjs.com npmjs.org'],
    ['sentry', 'Sentry', 'sentry.io sentry-cdn.com'],
    [
      'datadog',
      'Datadog',
      'datadoghq.com datadoghq.eu datadoghq-browser-agent.com browser-intake-datadoghq.com',
    ],
    ['newrelic', 'New Relic', 'newrelic.com nr-data.net'],
    ['bugsnag', 'Bugsnag', 'bugsnag.com'],
    ['logrocket', 'LogRocket', 'logrocket.com lr-in.com'],
    ['grafana', 'Grafana Cloud', 'grafana.net grafana.com'],
  ],
  'ИИ и работа': [
    ['openai', 'OpenAI / ChatGPT', 'openai.com chatgpt.com oaistatic.com oaiusercontent.com'],
    [
      'gemini',
      'Google Gemini',
      'gemini.google.com generativelanguage.googleapis.com aistudio.google.com',
      'google',
    ],
    ['claude', 'Anthropic / Claude', 'anthropic.com claude.ai claude.com'],
    ['deepseek', 'DeepSeek', 'deepseek.com'],
    ['mistral', 'Mistral AI', 'mistral.ai'],
    ['hf', 'Hugging Face', 'huggingface.co hf.space hf.co'],
    ['perplexity', 'Perplexity', 'perplexity.ai'],
    ['figma', 'Figma', 'figma.com figma.site'],
    ['notion', 'Notion', 'notion.so notion.site notion.com'],
    ['zoomus', 'Zoom', 'zoom.us zoom.com'],
    ['slack', 'Slack', 'slack.com slack-edge.com slack-imgs.com'],
    [
      'gdocs',
      'Google Документы',
      'docs.google.com drive.google.com drive.usercontent.google.com sheets.googleapis.com forms.gle',
      'google',
    ],
    ['ydisk', 'Яндекс Диск', 'disk.yandex.ru disk.yandex.com disk.yandex.net yadi.sk', 'yandex'],
    ['office', 'Microsoft 365', 'office.com office.net office365.com sharepoint.com microsoft365.com'],
  ],
  'Другие домены': [
    ['google', 'Google', 'google.com google.ru googleapis.com googleusercontent.com ggpht.com'],
    ['yandex', 'Яндекс', 'yandex.ru yandex.net yandex.com ya.ru'],
    [
      'cloudflare',
      'Cloudflare',
      'cloudflare.com cloudflare.net cloudflareaccess.com cloudflare-ipfs.com one.one.one.one',
    ],
  ],
}
export const categories = Object.keys(groups)
export const catalog = Object.entries(groups).flatMap(([group, entries]) =>
  entries.map(([key, name, domains, parent, aliases = '']) => ({
    key,
    name,
    group,
    parent,
    hosts: domains.split(' '),
    search: [name, group, domains, parent, aliases].join(' ').toLowerCase(),
  })),
)
const index = new Map(catalog.flatMap((item) => item.hosts.map((host) => [host, item])))
const captcha = index.get('recaptcha.net')
export function serviceFor(host, path = '') {
  let suffix = host.toLowerCase().replace(/\.$/, '')
  if (
    ['www.google.com', 'www.gstatic.com', 'google.com'].includes(suffix) &&
    /^\/recaptcha(?:\/|$)/.test(path)
  )
    return captcha
  while (suffix) {
    if (index.has(suffix)) return index.get(suffix)
    const dot = suffix.indexOf('.')
    if (dot === -1) break
    suffix = suffix.slice(dot + 1)
  }
}
export function serviceFlags(input) {
  return Object.fromEntries(
    catalog.map(({ key, parent }) => [
      key,
      typeof input[key] === 'boolean' ? input[key] : !parent || input[parent] !== false,
    ]),
  )
}

export const inList = (host, list) => list.some((d) => host === d || host.endsWith('.' + d))
export function domainList(raw = '') {
  const values = Array.isArray(raw)
    ? raw
    : String(raw)
        .trim()
        .split(/[\s,;]+/)
  if (values.length > 200) throw Error('Укажите до 200 доменов.')
  return [
    ...new Set(
      values.filter(Boolean).map((value) => {
        const d = String(value).trim().replace(/^\*\./, '').replace(/\.$/, '')
        if (!/^[\p{L}\p{N}.-]+$/u.test(d) || d.includes('..') || d.length > 253)
          throw Error('В списке нужны домены без протокола и пути.')
        return new URL('https://' + d).hostname
      }),
    ),
  ]
}
export function blockedBy(host, cfg, path = '') {
  host = host.toLowerCase().replace(/\.$/, '')
  if (inList(host, cfg.exceptions)) return ''
  if (inList(host, cfg.deny)) return 'Блок-лист'
  const service = serviceFor(host, path)
  if (service && cfg[service.key] === false) {
    if (
      service.parent &&
      !cfg[service.parent] &&
      !catalog.some((s) => s.parent === service.parent && cfg[s.key])
    )
      return catalog.find((s) => s.key === service.parent).name
    return service.name
  }
  if (inList(host, [cfg.host])) return ''
  if (cfg.onlyRU && !inList(host, ['ru', 'su', 'xn--p1ai'])) return 'Вне зон .ru, .рф, .su'
  if ((cfg.firstParty || cfg.allow.length) && !inList(host, cfg.allow)) return 'Вне белого списка'
  return ''
}
