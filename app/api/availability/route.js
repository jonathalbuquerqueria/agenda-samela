import { google } from 'googleapis';
import { NextResponse } from 'next/server';

const WORK_START_HOUR   = 9;
const WORK_END_HOUR     = 18;
const SLOT_DURATION_MIN = 60;
const CALENDAR_ID       = process.env.GOOGLE_CALENDAR_ID;
const WORKING_DAYS      = [2, 3, 4, 5, 6]; // Ter-Sáb

function buildAuth() {
  const rawKey    = process.env.GOOGLE_PRIVATE_KEY || '';
  const privateKey = rawKey.replace(/^"|"$/g, '').replace(/\\n/g, '\n');
  return new google.auth.GoogleAuth({
    credentials: {
      type:             'service_account',
      project_id:       'projetosamela',
      private_key_id:   process.env.GOOGLE_PRIVATE_KEY_ID,
      private_key:      privateKey,
      client_email:     process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      client_id:        process.env.GOOGLE_CLIENT_ID,
      auth_uri:         'https://accounts.google.com/o/oauth2/auth',
      token_uri:        'https://oauth2.googleapis.com/token',
    },
    scopes: ['https://www.googleapis.com/auth/calendar.readonly'],
  });
}

// Retorna o número do dia da semana (0=Dom, 1=Seg, 2=Ter...) sem risco de fuso
function getDayOfWeek(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function generateAllSlots() {
  const slots = [];
  for (let h = WORK_START_HOUR; h < WORK_END_HOUR; h++) {
    slots.push(`${String(h).padStart(2, '0')}:00`);
  }
  return slots;
}

// Londres em junho está em BST = UTC+1
// Em outubro/novembro volta para GMT = UTC+0
// Calcula offset real para uma data específica
function getLondonOffsetHours(dateStr) {
  // BST: último domingo de março → último domingo de outubro
  const [y, m, d] = dateStr.split('-').map(Number);
  // Verifica se a data está entre março e outubro de forma simplificada
  // (suficientemente correto para este uso)
  if (m > 3 && m < 10) return 1; // claramente BST
  if (m < 3 || m > 10) return 0; // claramente GMT
  // Março: BST começa no último domingo
  if (m === 3) {
    const lastSunday = getLastSunday(y, 3);
    return d >= lastSunday ? 1 : 0;
  }
  // Outubro: BST termina no último domingo
  if (m === 10) {
    const lastSunday = getLastSunday(y, 10);
    return d < lastSunday ? 1 : 0;
  }
  return 1;
}

function getLastSunday(year, month) {
  // Retorna o dia do último domingo do mês
  const lastDay = new Date(year, month, 0).getDate();
  const lastDate = new Date(year, month - 1, lastDay);
  const dow = lastDate.getDay();
  return lastDay - dow;
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const dateStr = searchParams.get('date');

  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return NextResponse.json({ error: 'Data inválida' }, { status: 400 });
  }

  const dayOfWeek = getDayOfWeek(dateStr);
  if (!WORKING_DAYS.includes(dayOfWeek)) {
    return NextResponse.json(
      { slots: [], isWorkingDay: false },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const auth     = buildAuth();
    const calendar = google.calendar({ version: 'v3', auth });

    const timeMinUTC = `${dateStr}T00:00:00Z`;
    const timeMaxUTC = `${dateStr}T23:59:59Z`;

    // Faz as duas consultas em paralelo para ser mais rápido
    const [freeBusyRes, eventsRes] = await Promise.all([
      // 1. Consulta freebusy (captura eventos com hora marcada)
      calendar.freebusy.query({
        requestBody: {
          timeMin:  timeMinUTC,
          timeMax:  timeMaxUTC,
          timeZone: 'Europe/London',
          items:    [{ id: CALENDAR_ID }],
        },
      }),
      // 2. Consulta events.list (captura eventos de DIA INTEIRO)
      calendar.events.list({
        calendarId:   CALENDAR_ID,
        timeMin:      timeMinUTC,
        timeMax:      timeMaxUTC,
        singleEvents: true,
        maxResults:   50,
      }),
    ]);

    // Verifica se existe algum evento de DIA INTEIRO que bloqueia o dia todo
    const items = eventsRes.data.items || [];
    const hasAllDayBlock = items.some((ev) => {
      const isAllDay     = !!ev.start?.date && !ev.start?.dateTime;
      const notCancelled = ev.status !== 'cancelled';
      // Qualquer evento de dia inteiro bloqueia — independente de "Livre" ou "Ocupado"
      return isAllDay && notCancelled;
    });

    if (hasAllDayBlock) {
      return NextResponse.json(
        { slots: [], isWorkingDay: true, allDayBlock: true, date: dateStr },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    // Períodos ocupados do freebusy
    const busyPeriods = freeBusyRes.data.calendars?.[CALENDAR_ID]?.busy || [];

    const offsetH  = getLondonOffsetHours(dateStr);
    const [y, m, d] = dateStr.split('-').map(Number);
    const allSlots  = generateAllSlots();

    const freeSlots = allSlots.filter((slotTime) => {
      const [h] = slotTime.split(':').map(Number);
      // Converte horário de Londres → UTC
      const slotStartUTC = new Date(Date.UTC(y, m - 1, d, h - offsetH, 0, 0));
      const slotEndUTC   = new Date(slotStartUTC.getTime() + SLOT_DURATION_MIN * 60000);

      return !busyPeriods.some(({ start, end }) => {
        const bStart = new Date(start);
        const bEnd   = new Date(end);
        return slotStartUTC < bEnd && slotEndUTC > bStart;
      });
    });

    return NextResponse.json(
      { slots: freeSlots, isWorkingDay: true, date: dateStr },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    );

  } catch (err) {
    console.error('[Availability API Error]', err?.message, err?.cause?.message);
    return NextResponse.json(
      { error: 'Erro ao consultar a agenda.', detail: err?.cause?.message || err?.message },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
