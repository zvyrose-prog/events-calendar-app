import { useState } from 'react';
import EventDetailsModal from './EventDetailsModal';

const CASUAL_COLOR = '#ea580c';

// ריבוע של אירוע מזדמן - מוצג ביום שלו, מעל ריבועי האומנים הקבועים
export default function CasualEventSquare({ event, onEdit }) {
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);

  return (
    <>
      <div
        className="artist-square"
        style={{
          gridColumn: '1 / -1', // לכל רוחב היום
          backgroundColor: event.isTentative ? `${CASUAL_COLOR}25` : CASUAL_COLOR,
          color: event.isTentative ? CASUAL_COLOR : '#fff',
          border: `1px solid ${CASUAL_COLOR}`,
        }}
        title={`אירוע מזדמן: ${event.casualArtistName}`}
        onClick={(e) => {
          e.stopPropagation();
          setIsDetailsOpen(true);
        }}
      >
        {event.isTentative ? '❓' : '⭐'} {event.casualArtistName}
      </div>

      <EventDetailsModal
        isOpen={isDetailsOpen}
        onClose={() => setIsDetailsOpen(false)}
        event={event}
        artist={{ name: event.casualArtistName, role: '(אומן מזדמן)', phone: event.casualArtistPhone }}
        onEdit={(eventToEdit) => {
          setIsDetailsOpen(false);
          onEdit(eventToEdit);
        }}
      />
    </>
  );
}
