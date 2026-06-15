'use client';

import { useState, useEffect, useRef } from 'react';
import useSWR from 'swr';
import styles from './page.module.css';

const DAYS_PT   = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const DAYS_FULL = ['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'];
const MONTHS_PT = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho',
                   'Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const WORKING_DAYS = [2, 3, 4, 5, 6];

function toDateStr(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}
function todayStr() { return toDateStr(new Date()); }

function getNextWorkingDays(count, from) {
  const days   = [];
  const cursor = new Date(from || new Date());
  cursor.setHours(0, 0, 0, 0);
  while (days.length < count) {
    if (WORKING_DAYS.includes(cursor.getDay())) days.push(new Date(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}

const fetcher = (url) => fetch(url, { cache: 'no-store' }).then((r) => r.json());

export default function Home() {
  const [selectedDate, setSelectedDate] = useState(null);
  const [calMonth,     setCalMonth]     = useState(new Date());
  const [quickDays,    setQuickDays]    = useState([]);
  const [toast,        setToast]        = useState(false);
  const toastTimer   = useRef(null);
  const prevSlotsRef = useRef([]);

  useEffect(() => {
    const days = getNextWorkingDays(7, new Date());
    setQuickDays(days);
    if (days.length > 0) {
      setSelectedDate(toDateStr(days[0]));
      setCalMonth(new Date(days[0]));
    }
  }, []);

  const apiUrl = selectedDate ? `/api/availability?date=${selectedDate}` : null;
  const { data, isLoading } = useSWR(apiUrl, fetcher, {
    refreshInterval: 10000,
    revalidateOnFocus: true,
    dedupingInterval:  5000,
  });

  useEffect(() => {
    if (!data?.slots) return;
    prevSlotsRef.current = data.slots;
  }, [data?.slots]);

  const showToast = () => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(true);
    toastTimer.current = setTimeout(() => setToast(false), 5000);
  };

  const handleSelectDate = (date) => {
    setSelectedDate(toDateStr(date));
    setCalMonth(new Date(date));
  };

  const calCells = () => {
    const year        = calMonth.getFullYear();
    const month       = calMonth.getMonth();
    const firstDow    = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const todayDate   = new Date(); todayDate.setHours(0,0,0,0);
    const cells       = [];
    for (let i = 0; i < firstDow; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const date = new Date(year, month, d);
      cells.push({
        date,
        isWorking: WORKING_DAYS.includes(date.getDay()),
        isPast:    date < todayDate,
        isToday:   toDateStr(date) === todayStr(),
        isSelected:toDateStr(date) === selectedDate,
      });
    }
    return cells;
  };

  const selectedDateObj = selectedDate
    ? (() => { const [y,m,d] = selectedDate.split('-').map(Number); return new Date(y,m-1,d); })()
    : null;

  const slots     = data?.slots || [];
  const isWorking = data?.isWorkingDay !== false;
  const hasError  = !!data?.error;

  return (
    <div className={styles.root}>
      <div className={styles.topBar} />

      <div className={styles.wrapper}>

        {/* ===== HEADER ===== */}
        <header className={styles.header}>
          {/* Linha superior: foto + nome */}
          <div className={styles.headerTop}>
            <div className={styles.avatarWrap}>
              <img
                src="/samela.jpg"
                alt="Sâmela Amarante"
                className={styles.avatarImg}
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                  e.currentTarget.nextElementSibling.style.display = 'flex';
                }}
              />
              <div className={styles.avatarFallback} aria-hidden="true">SA</div>
            </div>

            <div className={styles.headerInfo}>
              <h1 className={styles.profileName}>Sâmela Amarante</h1>
              <p className={styles.profileStudio}>Studio Londres</p>
            </div>
          </div>

          {/* Aviso full-width abaixo */}
          <button className={styles.noticeBox} onClick={showToast} aria-label="Ver informações sobre agendamento">
            <p className={styles.noticeText}>
              Este link é apenas para <strong>visualização dos horários disponíveis</strong>.
              Para agendar, volte ao WhatsApp e realize o pagamento, um novo link será liberado
              para que você reserve seu horário.
            </p>
          </button>
        </header>

        <div className={styles.body}>

          {/* ===== CALENDÁRIO ===== */}
          <aside className={styles.calCard}>
            <p className={styles.calTitle}>Selecione um horário</p>

            <div className={styles.calNav}>
              <button className={styles.calNavBtn}
                onClick={() => setCalMonth(p => new Date(p.getFullYear(), p.getMonth()-1, 1))}
                aria-label="Mês anterior">‹</button>
              <span className={styles.calMonthLabel}>
                {MONTHS_PT[calMonth.getMonth()]} {calMonth.getFullYear()}
              </span>
              <button className={styles.calNavBtn}
                onClick={() => setCalMonth(p => new Date(p.getFullYear(), p.getMonth()+1, 1))}
                aria-label="Próximo mês">›</button>
            </div>

            <div className={styles.calGrid}>
              {DAYS_PT.map(d => <div key={d} className={styles.calHead}>{d}</div>)}
              {calCells().map((cell, i) =>
                !cell ? <div key={`e${i}`} /> :
                <button
                  key={i}
                  disabled={!cell.isWorking || cell.isPast}
                  onClick={() => handleSelectDate(cell.date)}
                  className={[
                    styles.calCell,
                    cell.isSelected  ? styles.calCellSelected : '',
                    cell.isToday     ? styles.calCellToday    : '',
                    (!cell.isWorking || cell.isPast) ? styles.calCellOff : styles.calCellOn,
                  ].join(' ')}
                  aria-label={`${cell.date.getDate()} de ${MONTHS_PT[cell.date.getMonth()]}`}
                  aria-pressed={cell.isSelected}
                >
                  {cell.date.getDate()}
                </button>
              )}
            </div>

            <div className={styles.calLegend}>
              <span className={styles.legendItem}><span className={styles.dot} />Disponível</span>
              <span className={styles.legendItem}><span className={`${styles.dot} ${styles.dotOff}`} />Indisponível</span>
            </div>
          </aside>

          {/* ===== SEÇÃO DE HORÁRIOS ===== */}
          <section className={styles.slotsCard}>
            <div className={styles.slotsHeader}>

              {/* Navegação por semana */}
              <div className={styles.weekNav}>
                <button className={styles.weekNavBtn}
                  onClick={() => {
                    const first = quickDays[0] ? new Date(quickDays[0]) : new Date();
                    first.setDate(first.getDate() - 7);
                    const today = new Date(); today.setHours(0,0,0,0);
                    setQuickDays(getNextWorkingDays(7, first < today ? today : first));
                  }}
                  aria-label="Semana anterior">‹</button>

                <div className={styles.weekDays}>
                  {quickDays.map((day, i) => {
                    const dStr    = toDateStr(day);
                    const isSel   = dStr === selectedDate;
                    const isToday = dStr === todayStr();
                    return (
                      <button
                        key={i}
                        className={`${styles.weekDay} ${isSel ? styles.weekDayActive : ''}`}
                        onClick={() => handleSelectDate(day)}
                        aria-pressed={isSel}
                      >
                        <span className={styles.weekDayName}>{DAYS_PT[day.getDay()]}</span>
                        <span className={styles.weekDayNum}>{day.getDate()}</span>
                        {isToday && <span className={styles.todayBadge}>Hoje</span>}
                      </button>
                    );
                  })}
                </div>

                <button className={styles.weekNavBtn}
                  onClick={() => {
                    const last = quickDays[quickDays.length - 1] || new Date();
                    const next = new Date(last); next.setDate(next.getDate() + 1);
                    setQuickDays(getNextWorkingDays(7, next));
                  }}
                  aria-label="Próxima semana">›</button>
              </div>

              {/* Data selecionada */}
              <div className={styles.slotsDateRow}>
                <div>
                  <h2 className={styles.slotsDate}>
                    {selectedDateObj
                      ? `${DAYS_FULL[selectedDateObj.getDay()]}, ${selectedDateObj.getDate()} de ${MONTHS_PT[selectedDateObj.getMonth()]}`
                      : 'Selecione um dia'}
                  </h2>
                  <p className={styles.slotsTimezone}>(GMT +01:00) Horário Britânico</p>
                </div>
              </div>
            </div>

            {/* ---- Corpo ---- */}
            <div className={styles.slotsBody}>
              {isLoading && (
                <div className={styles.skeletonGrid}>
                  {Array.from({length:9}).map((_,i) => <div key={i} className={styles.skeleton} />)}
                </div>
              )}

              {!isLoading && hasError && (
                <div className={styles.stateBox}>
                  <span className={styles.stateIcon}>⚠️</span>
                  <p className={styles.stateTitle}>Erro de conexão</p>
                  <p className={styles.stateDesc}>{data.detail || 'Não foi possível carregar os horários.'}</p>
                </div>
              )}

              {!isLoading && !hasError && data && !isWorking && (
                <div className={styles.stateBox}>
                  <span className={styles.stateIcon}>🌿</span>
                  <p className={styles.stateTitle}>Dia de descanso</p>
                  <p className={styles.stateDesc}>
                    Sâmela atende de Terça a Sábado.<br/>
                    Escolha outro dia para ver os horários.
                  </p>
                </div>
              )}

              {!isLoading && !hasError && data && isWorking && slots.length === 0 && (
                <div className={styles.stateBox}>
                  <span className={styles.stateIcon}>📅</span>
                  <p className={styles.stateTitle}>Sem horários disponíveis</p>
                  <p className={styles.stateDesc}>
                    Todos os horários deste dia já estão reservados.<br/>
                    Tente outro dia da semana.
                  </p>
                </div>
              )}

              {!isLoading && !hasError && data && isWorking && slots.length > 0 && (
                <div className={styles.slotsGrid}>
                  {slots.map((slot, i) => (
                    <button
                      key={slot}
                      className={styles.slotBtn}
                      style={{ animationDelay: `${i * 40}ms` }}
                      onClick={showToast}
                      aria-label={`Horário ${slot} — apenas visualização`}
                    >
                      {slot}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Rodapé */}
            <div className={styles.slotsFooter}>
              Criado com a tecnologia de agendamento de horários do Google Agenda. Uso sujeito à{' '}
              <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">Política de Privacidade</a>
              {' '}e aos{' '}
              <a href="https://policies.google.com/terms" target="_blank" rel="noopener noreferrer">Termos de Serviço</a>
              {' '}do Google Agenda.
            </div>
          </section>
        </div>
      </div>

      {/* ===== TOAST ===== */}
      <div
        className={`${styles.toast} ${toast ? styles.toastVisible : ''}`}
        role="alert"
        aria-live="polite"
      >
        <span className={styles.toastIcon}>💬</span>
        <div>
          <strong>Apenas visualização</strong>
          <p>
            Este link é apenas para visualização dos horários disponíveis.
            Para agendar, volte ao WhatsApp e realize o pagamento, um novo link
            será liberado para que você reserve seu horário.
          </p>
        </div>
        <button className={styles.toastClose} onClick={() => setToast(false)} aria-label="Fechar">✕</button>
      </div>
    </div>
  );
}
