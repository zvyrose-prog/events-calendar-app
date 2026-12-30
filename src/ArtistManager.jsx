import { useState } from 'react';
import AddArtistModal from './AddArtistModal'; // ודא שהנתיב תואם לקבצים שלך

export default function ArtistManager({ isOpen, onClose, artists, onDelete, onAddArtist, onEditArtist }) {
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingArtist, setEditingArtist] = useState(null); // שומר את האומן שעורכים כרגע

  // אם החלון לא אמור להיות פתוח, אל תרנדר שום דבר
  if (!isOpen) return null;

  return (
    <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.65)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={onClose}>
      <div dir="rtl" style={{ backgroundColor: '#1e293b', color: '#fff', padding: '24px', borderRadius: '14px', width: '420px', maxWidth: '90vw', boxSizing: 'border-box', border: '1px solid #334155' }} onClick={(e) => e.stopPropagation()}>
        
        {/* כותרת וכפתור הוספת אומן חדש בשורה אחת */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
          <h3 style={{ margin: 0 }}>🎤 מאגר אומנים רשומים</h3>
          <button 
            onClick={() => { setEditingArtist(null); setIsAddModalOpen(true); }}
            style={{ padding: '8px 14px', backgroundColor: '#0284c7', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer', whiteSpace: 'nowrap' }}
          >
            + הוסף אומן
          </button>
        </div>

        <div style={{ maxHeight: '50vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {artists.length === 0 ? <p style={{ color: '#94a3b8', fontSize: '0.9rem', textAlign: 'center' }}>אין אומנים במאגר</p> : null}
          {artists.map(artist => (
            <div key={artist.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', backgroundColor: '#0f172a', padding: '8px 12px', borderRadius: '8px' }}>
              <div style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                <span style={{ backgroundColor: artist.color, display: 'inline-block', width: '12px', height: '12px', borderRadius: '50%', marginLeft: '8px' }}></span>
                <strong>{artist.name}</strong> {artist.role} <br/>
                <small style={{ color: '#94a3b8', fontSize: '0.8rem' }}>
                  📞 {artist.phone || 'לא הוזן'} | 🔑 {artist.password || 'לא הוזן'}
                </small>
              </div>

              {/* כפתורי פעולה: עריכה ומחיקה */}
              <div style={{ display: 'flex', gap: '5px', flexShrink: 0 }}>
                <button 
                  onClick={() => { setEditingArtist(artist); setIsAddModalOpen(true); }}
                  style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer', fontSize: '1rem' }}
                  title="עריכה"
                >
                  ✏️
                </button>
                <button 
                  onClick={() => onDelete(artist.id)}
                  style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '1rem' }}
                  title="מחיקה"
                >
                  🗑️
                </button>
              </div>
            </div>
          ))}
        </div>

        <button onClick={onClose} style={{ marginTop: '18px', width: '100%', padding: '10px', backgroundColor: '#334155', color: '#fff', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold' }}>
          סגור
        </button>

        {/* חלון הוספה / עריכת אומן נפתח מתוך מסך הניהול */}
        <AddArtistModal 
          key={editingArtist ? `edit-${editingArtist.id}` : `add-${artists.length}-${isAddModalOpen}`}
          isOpen={isAddModalOpen} 
          onClose={() => { setIsAddModalOpen(false); setEditingArtist(null); }} 
          onSave={(artistData) => {
            if (editingArtist) {
              onEditArtist({ ...editingArtist, ...artistData }); // עדכון אומן קיים
            } else {
              onAddArtist(artistData); // הוספת אומן חדש
            }
            setIsAddModalOpen(false);
            setEditingArtist(null);
          }}
          existingArtist={editingArtist} // מעביר את נתוני האומן לטופס במצב עריכה
          artists={artists} // מעביר את רשימת האומנים כדי לבדוק צבעים תפוסים
        />

        

      </div>
    </div>
  );
}