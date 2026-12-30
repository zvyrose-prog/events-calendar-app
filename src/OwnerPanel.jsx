import { useEffect, useState } from 'react';
import { fetchCustomers, fetchBlockedIds, setCustomerBlocked, fetchAllowedEmails, addAllowedEmail, removeAllowedEmail, normalizeEmail } from './firebaseService';

const formatJoinDate = (createdAt) => {
  const date = new Date(createdAt || '');
  return isNaN(date.getTime()) ? 'לא ידוע' : date.toLocaleDateString('he-IL');
};

const formatLastSeen = (lastSeenAt) => {
  const date = new Date(lastSeenAt || '');
  if (isNaN(date.getTime())) return 'עוד לא ידוע';

  const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const days = Math.round((startOfDay(new Date()) - startOfDay(date)) / 86400000);
  if (days <= 0) return 'היום';
  if (days === 1) return 'אתמול';
  if (days <= 30) return `לפני ${days} ימים`;
  return date.toLocaleDateString('he-IL');
};

// מסך "ניהול לקוחות" לבעלים בלבד: הוספת לקוחות, צפייה, חסימה ושחרור.
// ההגנה האמיתית היא בכללים של Firebase, לא בהסתרת המסך
export default function OwnerPanel({ onClose }) {
  const [customers, setCustomers] = useState(null); // null = עדיין נטען
  const [hasError, setHasError] = useState(false);
  const [search, setSearch] = useState('');
  const [blockedIds, setBlockedIds] = useState(null); // null = לא ידוע, ואז לא מציגים כפתורי חסימה
  const [blockingUnavailable, setBlockingUnavailable] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [allowedEmails, setAllowedEmails] = useState(null); // null = לא ידוע, ואז לא מציגים את "הוסף לקוח"
  const [addingUnavailable, setAddingUnavailable] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [addMessage, setAddMessage] = useState(null); // { text, isError }

  useEffect(() => {
    let isActive = true;
    fetchCustomers()
      .then(list => { if (isActive) setCustomers(list); })
      .catch(error => {
        console.error("שגיאה בטעינת הלקוחות:", error);
        if (isActive) setHasError(true);
      });
    fetchBlockedIds()
      .then(ids => { if (isActive) setBlockedIds(ids); })
      .catch(error => {
        console.error("שגיאה בטעינת רשימת החסומים:", error);
        if (isActive) setBlockingUnavailable(true);
      });
    fetchAllowedEmails()
      .then(emails => { if (isActive) setAllowedEmails(emails); })
      .catch(error => {
        console.error("שגיאה בטעינת המיילים המאושרים:", error);
        if (isActive) setAddingUnavailable(true);
      });
    return () => { isActive = false; };
  }, []);

  const registeredEmails = (customers || []).map(c => normalizeEmail(c.email));
  // מייל שאושר ועדיין אין לו כרטיס לקוח
  const pendingEmails = customers ? (allowedEmails || []).filter(email => !registeredEmails.includes(email)) : [];

  const handleAddEmail = async (e) => {
    e.preventDefault();
    const email = normalizeEmail(newEmail);
    if (!/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(email)) {
      setAddMessage({ text: 'כתובת המייל אינה תקינה.', isError: true });
      return;
    }
    if (registeredEmails.includes(email)) {
      setAddMessage({ text: 'המייל הזה כבר רשום כלקוח.', isError: true });
      return;
    }
    if (pendingEmails.includes(email)) {
      setAddMessage({ text: 'המייל הזה כבר אושר וממתין להרשמה.', isError: true });
      return;
    }

    setIsAdding(true);
    try {
      await addAllowedEmail(email);
      setAllowedEmails(prev => prev.includes(email) ? prev : [...prev, email]);
      setNewEmail('');
      setAddMessage({ text: 'המייל אושר. עכשיו אפשר לשלוח ללקוח את הקישור ליומן.', isError: false });
    } catch (error) {
      console.error("שגיאה בהוספת לקוח:", error);
      setAddMessage({ text: 'ההוספה נכשלה. נסה שוב.', isError: true });
    } finally {
      setIsAdding(false);
    }
  };

  const handleRemoveEmail = async (email) => {
    if (!window.confirm(`לבטל את האישור של ${email}? לא יהיה אפשר לפתוח איתו יומן.`)) return;
    try {
      await removeAllowedEmail(email);
      setAllowedEmails(prev => prev.filter(item => item !== email));
      setAddMessage(null);
    } catch (error) {
      console.error("שגיאה בביטול האישור:", error);
      alert("הפעולה נכשלה, והמייל עדיין מאושר.");
    }
  };

  const handleToggleBlock = async (customer, shouldBlock) => {
    if (shouldBlock && !window.confirm(`לחסום את ${customer.email || 'הלקוח'}? היומן שלו ייסגר עד שתשחרר אותו. הנתונים לא יימחקו.`)) return;

    setBusyId(customer.id);
    try {
      await setCustomerBlocked(customer.id, shouldBlock);
      setBlockedIds(prev => shouldBlock ? [...prev, customer.id] : prev.filter(id => id !== customer.id));
    } catch (error) {
      console.error("שגיאה בשינוי מצב הלקוח:", error);
      alert("הפעולה נכשלה, ומצב הלקוח לא השתנה.");
    } finally {
      setBusyId(null);
    }
  };

  const term = search.trim().toLowerCase();
  const termDigits = /^[\d\s+()-]+$/.test(term) ? term.replace(/\D/g, '') : '';
  const visibleCustomers = (customers || []).filter(c =>
    !term ||
    (c.email || '').toLowerCase().includes(term) ||
    (termDigits && (c.phone || '').replace(/\D/g, '').includes(termDigits))
  );

  const messageStyle = { color: '#94a3b8', fontSize: '0.9rem', textAlign: 'center' };

  return (
    <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.65)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={onClose}>
      <div dir="rtl" style={{ backgroundColor: '#1e293b', color: '#fff', padding: '24px', borderRadius: '14px', width: '460px', maxWidth: '90vw', boxSizing: 'border-box', border: '1px solid #334155' }} onClick={(e) => e.stopPropagation()}>
        <h3 style={{ marginTop: 0, marginBottom: '16px' }}>👑 ניהול לקוחות{customers ? ` (${customers.length})` : ''}</h3>

        {customers && addingUnavailable && <p style={{ ...messageStyle, marginTop: 0 }}>הוספת לקוחות לא זמינה. יש לוודא שהכללים החדשים פורסמו ב-Firebase.</p>}

        {customers && allowedEmails && (
          <div style={{ marginBottom: '16px' }}>
            <form onSubmit={handleAddEmail} noValidate style={{ display: 'flex', gap: '8px' }}>
              <input
                type="email"
                dir="ltr"
                placeholder="המייל של הלקוח החדש..."
                value={newEmail}
                onChange={(e) => { setNewEmail(e.target.value); setAddMessage(null); }}
                style={{ flex: 1, minWidth: 0, padding: '8px 12px', borderRadius: '8px', border: '1px solid #475569', backgroundColor: '#0f172a', color: '#fff', fontSize: '1rem' }}
              />
              <button type="submit" disabled={isAdding} style={{ padding: '8px 14px', backgroundColor: '#0284c7', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer', whiteSpace: 'nowrap' }}>
                הוסף לקוח
              </button>
            </form>
            {addMessage && <p style={{ margin: '8px 0 0', fontSize: '0.85rem', color: addMessage.isError ? '#f87171' : '#4ade80' }}>{addMessage.text}</p>}

            {pendingEmails.length > 0 && (
              <div style={{ marginTop: '12px' }}>
                <div style={{ fontSize: '0.8rem', color: '#94a3b8', marginBottom: '6px' }}>ממתינים להרשמה ({pendingEmails.length}):</div>
                <div style={{ maxHeight: '18vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {pendingEmails.map(email => (
                    <div key={email} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', backgroundColor: '#0f172a', padding: '6px 12px', borderRadius: '8px', overflowWrap: 'anywhere' }}>
                      <bdi>{email}</bdi>
                      <button onClick={() => handleRemoveEmail(email)} title="ביטול האישור" style={{ flexShrink: 0, background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '1rem' }}>
                        🗑️
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <input
          type="text"
          placeholder="חיפוש לפי מייל או טלפון..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ width: '100%', boxSizing: 'border-box', padding: '8px 12px', marginBottom: '16px', borderRadius: '8px', border: '1px solid #475569', backgroundColor: '#0f172a', color: '#fff', fontSize: '1rem' }}
        />

        <div style={{ maxHeight: '40vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {hasError && <p style={{ ...messageStyle, color: '#f87171' }}>לא ניתן לטעון את הלקוחות. בדוק את החיבור ואת ההרשאות ב-Firebase.</p>}
          {!hasError && !customers && <p style={messageStyle}>טוען לקוחות...</p>}
          {customers && visibleCustomers.length === 0 && <p style={messageStyle}>{term ? 'לא נמצאו לקוחות מתאימים' : 'עדיין אין לקוחות רשומים'}</p>}
          {customers && blockingUnavailable && <p style={{ ...messageStyle, margin: 0 }}>חסימת לקוחות לא זמינה. יש לוודא שהכללים החדשים פורסמו ב-Firebase.</p>}
          {visibleCustomers.map(customer => {
            const isCustomerBlocked = Boolean(blockedIds?.includes(customer.id));
            return (
            <div key={customer.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', backgroundColor: '#0f172a', padding: '8px 12px', borderRadius: '8px', border: `1px solid ${isCustomerBlocked ? '#ef4444' : 'transparent'}` }}>
              <div style={{ minWidth: 0, overflowWrap: 'anywhere', textAlign: 'right' }}>
              {isCustomerBlocked && <span style={{ color: '#f87171', fontWeight: 'bold' }}>🔒 חסום </span>}
              <strong><bdi>{customer.email || 'ללא מייל'}</bdi></strong><br />
              <small style={{ color: '#94a3b8', fontSize: '0.8rem' }}>
                📞 <bdi>{customer.phone || 'לא הוזן'}</bdi> | 📅 הצטרפות: {formatJoinDate(customer.createdAt)}<br />
                🕒 כניסה אחרונה: {formatLastSeen(customer.lastSeenAt)}
              </small>
              </div>
              {blockedIds && (
                <button
                  onClick={() => handleToggleBlock(customer, !isCustomerBlocked)}
                  disabled={busyId === customer.id}
                  style={{ flexShrink: 0, padding: '6px 12px', backgroundColor: isCustomerBlocked ? '#0284c7' : 'transparent', color: isCustomerBlocked ? '#fff' : '#f87171', border: `1px solid ${isCustomerBlocked ? '#0284c7' : '#ef4444'}`, borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold' }}
                >
                  {isCustomerBlocked ? 'שחרר' : 'חסום'}
                </button>
              )}
            </div>
            );
          })}
        </div>

        <button onClick={onClose} style={{ marginTop: '18px', width: '100%', padding: '10px', backgroundColor: '#334155', color: '#fff', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold' }}>
          סגור
        </button>
      </div>
    </div>
  );
}
