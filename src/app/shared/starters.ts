// Textos de inicio (para no empezar en blanco): campañas y avisos de servicio en español, inglés y ruso.
// Se cargan al crear una campaña o un aviso y se pueden cambiar o reemplazar por otra plantilla. Los demás idiomas
// usan el idioma por defecto de la campaña (o el primero que tenga texto, en los avisos).
const R = '<!--rich-->';
type Msg = { subject: string; text: string };

export const CAMPAIGN_STARTERS: { id: string; label: string; messages: Record<string, Msg> }[] = [
  { id: 'promo', label: '🎁 Oferta / descuento', messages: {
    es: { subject: '🎁 {name}, una oferta especial para ti', text: `${R}<h2>¡Hola, {name}!</h2><p>Por tiempo limitado tienes un <b>descuento especial</b> en tu VPN: navega rápido, seguro y sin bloqueos en todos tus dispositivos.</p><ul><li>Mismo enlace: no tienes que configurar nada de nuevo</li><li>Pago con tarjeta, transferencia o cripto</li><li>Soporte en tu idioma</li></ul><p><a class="btn" href="{link}">Ver la oferta</a></p><p>¿Dudas? Respóndenos por Telegram o WhatsApp y te ayudamos.</p>` },
    en: { subject: '🎁 {name}, a special offer for you', text: `${R}<h2>Hi, {name}!</h2><p>For a limited time you get a <b>special discount</b> on your VPN: fast, secure and unblocked browsing on all your devices.</p><ul><li>Same link: nothing to set up again</li><li>Pay by card, bank transfer or crypto</li><li>Support in your language</li></ul><p><a class="btn" href="{link}">See the offer</a></p><p>Questions? Reply to us on Telegram or WhatsApp and we'll help.</p>` },
    ru: { subject: '🎁 {name}, специальное предложение для вас', text: `${R}<h2>Здравствуйте, {name}!</h2><p>Только сейчас — <b>специальная скидка</b> на ваш VPN: быстрый, безопасный интернет без блокировок на всех устройствах.</p><ul><li>Та же ссылка — ничего не нужно настраивать заново</li><li>Оплата картой, переводом или криптовалютой</li><li>Поддержка на русском языке</li></ul><p><a class="btn" href="{link}">Смотреть предложение</a></p><p>Есть вопросы? Напишите нам в Telegram или WhatsApp — поможем.</p>` },
  } },
  { id: 'winback', label: '💜 Te extrañamos (clientes vencidos)', messages: {
    es: { subject: '{name}, te extrañamos 💜', text: `${R}<h2>¡Hola, {name}!</h2><p>Hace un tiempo que tu VPN no está activa. Mejoramos nuestros servidores para que tengas una conexión <b>más rápida y estable</b>, también con datos móviles.</p><p>Vuelve hoy: en un par de minutos estás conectado otra vez.</p><p><a class="btn" href="{link}">Volver a conectarme</a></p><p>Si tuviste algún problema, cuéntanos: queremos solucionarlo.</p>` },
    en: { subject: '{name}, we miss you 💜', text: `${R}<h2>Hi, {name}!</h2><p>Your VPN hasn't been active for a while. We've upgraded our servers for a <b>faster, more stable</b> connection, on mobile data too.</p><p>Come back today: you'll be connected again in a couple of minutes.</p><p><a class="btn" href="{link}">Reconnect now</a></p><p>If something went wrong, tell us: we want to fix it.</p>` },
    ru: { subject: '{name}, мы скучаем 💜', text: `${R}<h2>Здравствуйте, {name}!</h2><p>Ваш VPN давно не активен. Мы обновили серверы — теперь соединение <b>быстрее и стабильнее</b>, в том числе на мобильном интернете.</p><p>Возвращайтесь: подключение займёт пару минут.</p><p><a class="btn" href="{link}">Подключиться снова</a></p><p>Если что-то пошло не так — напишите нам, мы всё исправим.</p>` },
  } },
  { id: 'news', label: '🚀 Novedad / nuevo servidor', messages: {
    es: { subject: '🚀 Novedades en tu VPN', text: `${R}<h2>¡Novedades, {name}!</h2><p>Agregamos <b>nuevos servidores</b> y mejoramos la velocidad para que tu conexión sea aún mejor.</p><p>Para ver los nuevos servidores, <b>actualiza tu suscripción</b> en la app (en Happ: desliza hacia abajo en la lista de servidores).</p><p><a class="btn" href="{link}">Ir a mi cuenta</a></p>` },
    en: { subject: '🚀 What’s new in your VPN', text: `${R}<h2>News, {name}!</h2><p>We added <b>new servers</b> and improved speed so your connection is even better.</p><p>To see the new servers, <b>update your subscription</b> in the app (in Happ: pull down on the server list).</p><p><a class="btn" href="{link}">Go to my account</a></p>` },
    ru: { subject: '🚀 Новое в вашем VPN', text: `${R}<h2>Новости, {name}!</h2><p>Мы добавили <b>новые серверы</b> и ускорили соединение.</p><p>Чтобы увидеть новые серверы, <b>обновите подписку</b> в приложении (в Happ: потяните вниз список серверов).</p><p><a class="btn" href="{link}">Перейти в аккаунт</a></p>` },
  } },
  { id: 'renew', label: '⏰ Recordatorio de renovación', messages: {
    es: { subject: '⏰ {name}, no te quedes sin VPN', text: `${R}<h2>¡Hola, {name}!</h2><p>Renueva a tiempo y sigue conectado sin cortes. Tu enlace y tu configuración <b>no cambian</b>.</p><p><a class="btn" href="{link}">Renovar ahora</a></p><p>¿Prefieres pagar de otra forma? Escríbenos y lo coordinamos.</p>` },
    en: { subject: '⏰ {name}, don’t lose your VPN', text: `${R}<h2>Hi, {name}!</h2><p>Renew in time and stay connected without interruptions. Your link and settings <b>don't change</b>.</p><p><a class="btn" href="{link}">Renew now</a></p><p>Prefer another payment method? Message us and we'll sort it out.</p>` },
    ru: { subject: '⏰ {name}, не оставайтесь без VPN', text: `${R}<h2>Здравствуйте, {name}!</h2><p>Продлите подписку вовремя и оставайтесь на связи без перерывов. Ссылка и настройки <b>не меняются</b>.</p><p><a class="btn" href="{link}">Продлить сейчас</a></p><p>Удобнее другой способ оплаты? Напишите нам — договоримся.</p>` },
  } },
];

// Avisos de servicio: cortos (en Happ el título + texto caben en ~200 caracteres). La ventana de horas la añade el sistema.
export const NOTICE_STARTERS: Record<string, Record<string, { title: string; text: string }>> = {
  maintenance: {
    es: { title: 'Mantenimiento programado', text: 'Haremos mejoras en algunos servidores. Puede haber cortes breves; si pierdes conexión, cambia a otro servidor en la app.' },
    en: { title: 'Scheduled maintenance', text: 'We are upgrading some servers. There may be short outages; if you lose connection, switch to another server in the app.' },
    ru: { title: 'Плановые работы', text: 'Мы обновляем часть серверов. Возможны короткие перерывы; если связь пропала, выберите другой сервер в приложении.' },
  },
  incident: {
    es: { title: 'Fallas en algunos servidores', text: 'Algunos servidores tienen problemas y ya estamos trabajando en ello. Mientras tanto, conéctate a otro servidor de la lista.' },
    en: { title: 'Issues on some servers', text: 'Some servers are having problems and we are already on it. Meanwhile, connect to another server on the list.' },
    ru: { title: 'Сбой на части серверов', text: 'На некоторых серверах неполадки, мы уже их устраняем. Пока подключитесь к другому серверу из списка.' },
  },
  info: {
    es: { title: 'Aviso importante', text: 'Actualiza tu suscripción en la app para recibir los últimos servidores y ajustes.' },
    en: { title: 'Important notice', text: 'Update your subscription in the app to get the latest servers and settings.' },
    ru: { title: 'Важное сообщение', text: 'Обновите подписку в приложении, чтобы получить новые серверы и настройки.' },
  },
  resolved: {
    es: { title: 'Servicio restablecido', text: 'Todo funciona con normalidad otra vez. Si aún tienes problemas, actualiza tu suscripción en la app o escríbenos.' },
    en: { title: 'Service restored', text: 'Everything is working normally again. If you still have problems, update your subscription in the app or message us.' },
    ru: { title: 'Работа восстановлена', text: 'Всё снова работает. Если проблемы остались, обновите подписку в приложении или напишите нам.' },
  },
};
