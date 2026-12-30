import { useState } from 'react';

// רשימת צבעים אלגנטית ומקצועית ללוח השנה
const PRESET_COLORS = [
  "#3f51b5", // כחול עמוק
  "#009688", // ירוק / טורקיז
  "#673ab7", // סגול
  "#ff9800", // כתום חם
  "#e91e63", // ורוד / אדמדם
  "#00bcd4", // תכלת עז
  "#795548", // חום עץ
  "#607d8b"  // אפור פחם
];

export default function AddArtistModal({ isOpen, onClose, onSave, existingArtist, artists = [], artistsCount = 0 }) {
  const [name, setName] = useState(existingArtist?.name || "");
  const [role, setRole] = useState(existingArtist?.role || "");
  const [phone, setPhone] = useState(existingArtist?.phone || "");
  const [customColor, setCustomColor] = useState(null);

  // סנכרון השדות בעת מעבר בין הוספה לעריכה (ללא useEffect כדי למנוע שגיאת Linter)
  const currentSessionKey = `${isOpen}-${existingArtist?.id || 'new'}`;
  const [prevSessionKey, setPrevSessionKey] = useState(currentSessionKey);

  if (currentSessionKey !== prevSessionKey) {
    setPrevSessionKey(currentSessionKey);
    setName(existingArtist?.name || "");
    setRole(existingArtist?.role || "");
    setPhone(existingArtist?.phone || "");
    setCustomColor(null);
  }

  if (!isOpen) return null;

  // פונקציה שמחשבת בזמן אמת את הצבע של האומן בעריכה או הצבע הפנוי הבא בהוספה
  const getNextAvailableColor = () => {
    if (existingArtist && existingArtist.color) {
      return existingArtist.color;
    }
    
    if (artists && artists.length > 0) {
      const usedColors = artists.map(a => a.color?.toLowerCase());
      const availableColor = PRESET_COLORS.find(c => !usedColors.includes(c.toLowerCase()));
      if (availableColor) return availableColor;
    }

    const count = artists.length || artistsCount;
    return PRESET_COLORS[count % PRESET_COLORS.length];
  };

  const activeColor = customColor || getNextAvailableColor();

  const handleSaveClick = () => {
    if (!name.trim()) return;
    
    onSave({
      ...(existingArtist ? existingArtist : {}),
      name: name.trim(), 
      role: role.trim(), 
      phone: phone.trim(), 
      color: activeColor,
      // אם זה אומן קיים נשמור על המיקום שלו, ואם הוא חדש ניתן לו את הזמן הנוכחי כדי שייכנס בסוף!
      createdAt: existingArtist ? (existingArtist.createdAt ?? 0) : Date.now()
    });
    
    setName("");
    setRole("");
    setPhone("");
    setCustomColor(null);
  };

  const handleClose = () => {
    setCustomColor(null);
    onClose();
  };

  const fieldStyle = { display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '14px' };
  const labelStyle = { fontSize: '0.9rem', color: '#cbd5e1' };
  const inputStyle = { padding: '8px 12px', borderRadius: '8px', border: '1px solid #475569', backgroundColor: '#0f172a', color: '#fff', fontSize: '1rem' };

  return (
    <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.65)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={handleClose}>
      <div dir="rtl" style={{ backgroundColor: '#1e293b', color: '#fff', padding: '24px', borderRadius: '14px', width: '360px', maxWidth: '90vw', maxHeight: '90vh', overflowY: 'auto', boxSizing: 'border-box', border: '1px solid #334155' }} onClick={(e) => e.stopPropagation()}>
        <h3 style={{ marginTop: 0, marginBottom: '16px' }}>{existingArtist ? "✏️ עריכת אומן" : "🎤 הוספת אומן חדש"}</h3>
        
        <div style={fieldStyle}>
          <label style={labelStyle}>שם האומן:</label>
          <input type="text" style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} placeholder="לדוגמה: אבי כהן" />
        </div>
        
        <div style={fieldStyle}>
          <label style={labelStyle}>תפקיד:</label>
          <input type="text" style={inputStyle} value={role} onChange={(e) => setRole(e.target.value)} placeholder="לדוגמה: צלם וידאו" />
        </div>
        
        <div style={fieldStyle}>
          <label style={labelStyle}>טלפון נייד (לשליחת פרטי אירוע בוואטסאפ):</label>
          <input type="tel" style={inputStyle} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="050-1234567" dir="ltr" />
        </div>
        
        <div style={fieldStyle}>
          <label style={labelStyle}>צבע בלוח השנה:</label>
          <input type="color" style={{ width: '100%', height: '40px', padding: '4px', boxSizing: 'border-box', borderRadius: '8px', border: '1px solid #475569', backgroundColor: '#0f172a', cursor: 'pointer' }} value={activeColor} onChange={(e) => setCustomColor(e.target.value)} />
        </div>
        
        <div style={{ display: 'flex', gap: '8px', marginTop: '18px' }}>
          <button onClick={handleSaveClick} style={{ flex: 1, padding: '10px', backgroundColor: '#0284c7', color: '#fff', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold' }}>שמור אומן</button>
          <button onClick={handleClose} style={{ flex: 1, padding: '10px', backgroundColor: '#334155', color: '#fff', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold' }}>ביטול</button>
        </div>
      </div>
    </div>
  );
}