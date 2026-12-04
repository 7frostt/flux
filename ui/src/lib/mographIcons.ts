export interface MographIcon {
  id: string
  label: string
  color: string
  priority: 1 | 2 | 3
  /** Inner SVG markup rendered inside a 24x24 viewBox */
  svg: string
}

interface IconDef extends MographIcon {
  keywords: readonly string[]
}

const ICON_DEFS: readonly IconDef[] = [
  // ---- Celestial -----------------------------------------------------------
  {
    id: 'star',
    label: 'Star',
    color: '#fbbf24',
    priority: 3,
    keywords: ['star', 'stars', 'starry', 'stardust', 'constellation', 'superstar'],
    svg: '<path d="M12 2.2l2.1 6.2 6.4 1.6-6.4 1.7-2.1 6.3-2.1-6.3-6.4-1.7 6.4-1.6z" fill="currentColor"/><circle cx="19" cy="5" r="1.4" fill="currentColor" opacity="0.8"/>',
  },
  {
    id: 'moon',
    label: 'Moon',
    color: '#fde68a',
    priority: 3,
    keywords: ['moon', 'moonlight', 'lunar', 'crescent'],
    svg: '<path d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10z" fill="currentColor"/>',
  },
  {
    id: 'sun',
    label: 'Sun',
    color: '#fbbf24',
    priority: 3,
    keywords: ['sun', 'sunshine', 'sunlight', 'sunrise', 'sunset', 'sunny', 'dawn', 'morning'],
    svg: '<circle cx="12" cy="12" r="4.6" fill="currentColor"/><path d="M12 2.2v2.4M12 19.4v2.4M4.9 4.9l1.7 1.7M17.4 17.4l1.7 1.7M2.2 12h2.4M19.4 12h2.4M4.9 19.1l1.7-1.7M17.4 6.6l1.7-1.7" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  },
  {
    id: 'cloud',
    label: 'Sky',
    color: '#93c5fd',
    priority: 2,
    keywords: ['sky', 'skies', 'heaven', 'heavens', 'heavenly', 'cloud', 'clouds', 'cloudy', 'angel', 'angels', 'paradise'],
    svg: '<path d="M7.5 18.5h9.2a4.3 4.3 0 0 0 .7-8.54A5.5 5.5 0 0 0 6.8 8.7 4 4 0 0 0 7.5 18.5z" fill="currentColor"/>',
  },
  {
    id: 'world',
    label: 'World',
    color: '#38bdf8',
    priority: 2,
    keywords: ['world', 'earth', 'planet', 'globe', 'universe', 'galaxy', 'cosmos'],
    svg: '<circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.9" fill="none"/><ellipse cx="12" cy="12" rx="3.8" ry="8.5" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M3.8 9.2h16.4M3.8 14.8h16.4" stroke="currentColor" stroke-width="1.5"/>',
  },
  {
    id: 'comet',
    label: 'Comet',
    color: '#67e8f9',
    priority: 3,
    keywords: ['comet', 'meteor', 'rocket', 'orbit', 'space', 'astronaut'],
    svg: '<path d="M4 20L14 10M7 20l7-7M4 17l7-7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" opacity="0.75"/><path d="M16.8 4.2l1.2 3 3 1.2-3 1.2-1.2 3-1.2-3-3-1.2 3-1.2z" fill="currentColor"/>',
  },
  {
    id: 'rainbow',
    label: 'Rainbow',
    color: '#f472b6',
    priority: 2,
    keywords: ['rainbow', 'colors', 'color', 'colour', 'colours', 'prism', 'colorful'],
    svg: '<path d="M3.5 17a8.5 8.5 0 0 1 17 0" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" fill="none"/><path d="M7 17a5 5 0 0 1 10 0" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity="0.72" fill="none"/><path d="M10.2 17a1.8 1.8 0 0 1 3.6 0" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" opacity="0.45" fill="none"/>',
  },
  {
    id: 'horizon',
    label: 'Horizon',
    color: '#fdba74',
    priority: 2,
    keywords: ['eclipse', 'twilight', 'dusk', 'horizon', 'evening'],
    svg: '<path d="M3 16.5h18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M6.5 16.5a5.5 5.5 0 0 1 11 0" fill="currentColor"/><path d="M12 5v2.4M6.5 8.5l1.6 1.6M17.5 8.5l-1.6 1.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  },
  {
    id: 'compass',
    label: 'Compass',
    color: '#67e8f9',
    priority: 2,
    keywords: ['compass', 'north', 'south', 'east', 'west', 'lost', 'direction', 'guide', 'map'],
    svg: '<circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.8" fill="none"/><polygon points="15.8,8.2 13.4,13.4 8.2,15.8 10.6,10.6" fill="currentColor"/>',
  },
  {
    id: 'magic',
    label: 'Magic',
    color: '#e879f9',
    priority: 3,
    keywords: ['magic', 'magical', 'wonder', 'miracle', 'wish', 'wishes', 'wishing', 'spell', 'fantasy'],
    svg: '<path d="M10 3l1.6 4.8L16.4 9.4l-4.8 1.6L10 15.8l-1.6-4.8-4.8-1.6 4.8-1.6z" fill="currentColor"/><path d="M18 13l.9 2.5 2.5.9-2.5.9-.9 2.5-.9-2.5-2.5-.9 2.5-.9z" fill="currentColor" opacity="0.82"/>',
  },

  // ---- Emotion & Love ------------------------------------------------------
  {
    id: 'heart',
    label: 'Love',
    color: '#ff4d6d',
    priority: 3,
    keywords: ['love', 'loved', 'loving', 'lover', 'lovers', 'heart', 'hearts', 'heartbeat', 'darling', 'sweetheart', 'adore', 'baby', 'babe', 'honey', 'crush'],
    svg: '<path d="M12 20.5s-7.4-4.7-9.2-8.7C1.5 8.8 3.6 5.2 7 5.2c2 0 3.7 1.1 5 2.8 1.3-1.7 3-2.8 5-2.8 3.4 0 5.5 3.6 4.2 6.6-1.8 4-9.2 8.7-9.2 8.7z" fill="currentColor"/>',
  },
  {
    id: 'brokenHeart',
    label: 'Heartbreak',
    color: '#fb7185',
    priority: 3,
    keywords: ['broken', 'heartbreak', 'heartbroken', 'hurt', 'hurts', 'hurting', 'ache', 'aching', 'pain', 'painful', 'shatter', 'shattered', 'scar', 'scars'],
    svg: '<path d="M12 20.4s-7.3-4.6-9.1-8.6C1.6 8.8 3.7 5.2 7.1 5.2c1.9 0 3.5 1 4.7 2.6l-1.5 3.5 3.1 2-1.8 3.8 1.8 3.3z" fill="currentColor"/><path d="M13.8 7.5c1.1-1.4 2.5-2.3 4.1-2.3 3.4 0 5.5 3.6 4.2 6.6-1.3 2.9-5.2 6-7.6 7.7l1.2-3.2-3-1.9 1.7-3.6z" fill="currentColor" opacity="0.82"/>',
  },
  {
    id: 'tears',
    label: 'Tears',
    color: '#60a5fa',
    priority: 3,
    keywords: ['cry', 'crying', 'cried', 'cries', 'tear', 'tears', 'teardrop', 'weep', 'weeping', 'sob', 'sad', 'sorrow'],
    svg: '<path d="M12 3.2C9.2 7.5 6 11.1 6 14.6a6 6 0 0 0 12 0c0-3.5-3.2-7.1-6-11.4z" fill="currentColor"/><path d="M9.6 14.5a2.5 2.5 0 0 0 2 2.4" stroke="#07070a" stroke-width="1.6" stroke-linecap="round" fill="none" opacity="0.5"/>',
  },
  {
    id: 'smile',
    label: 'Smile',
    color: '#fcd34d',
    priority: 2,
    keywords: ['smile', 'smiling', 'smiled', 'laugh', 'laughing', 'laughed', 'happy', 'happiness', 'joy', 'glad', 'cheer'],
    svg: '<circle cx="12" cy="12" r="8.8" stroke="currentColor" stroke-width="1.9" fill="none"/><circle cx="9" cy="10" r="1.25" fill="currentColor"/><circle cx="15" cy="10" r="1.25" fill="currentColor"/><path d="M8.3 14.2a4.4 4.4 0 0 0 7.4 0" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" fill="none"/>',
  },
  {
    id: 'kiss',
    label: 'Kiss',
    color: '#f43f5e',
    priority: 3,
    keywords: ['kiss', 'kisses', 'kissing', 'kissed', 'lips', 'lip'],
    svg: '<path d="M3.2 12.2c2.2-2.6 5.2-3.4 8.8-1.4 3.6-2 6.6-1.2 8.8 1.4-2.5 3.4-5.4 5-8.8 5s-6.3-1.6-8.8-5z" fill="currentColor"/><path d="M5.6 12.3c2.4.7 4.5.9 6.4.3 1.9.6 4 .4 6.4-.3" stroke="#07070a" stroke-width="1.4" stroke-linecap="round" fill="none" opacity="0.55"/>',
  },
  {
    id: 'dream',
    label: 'Dream',
    color: '#c084fc',
    priority: 3,
    keywords: ['dream', 'dreams', 'dreaming', 'dreamed', 'dreamer', 'daydream', 'sleep', 'sleeping', 'asleep', 'lullaby', 'imagine'],
    svg: '<path d="M8.2 15.8h8.3a3.7 3.7 0 0 0 .6-7.35A4.8 4.8 0 0 0 7.7 7.4a3.5 3.5 0 0 0 .5 8.4z" fill="currentColor"/><circle cx="7.4" cy="19" r="1.5" fill="currentColor"/><circle cx="4.8" cy="21" r="1" fill="currentColor" opacity="0.8"/>',
  },
  {
    id: 'soul',
    label: 'Soul',
    color: '#a78bfa',
    priority: 2,
    keywords: ['soul', 'souls', 'spirit', 'mind', 'thoughts', 'thought', 'feeling', 'feelings', 'aura'],
    svg: '<path d="M12 3l6.5 9-6.5 9-6.5-9z" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M12 7.5l3.3 4.5-3.3 4.5-3.3-4.5z" fill="currentColor"/>',
  },
  {
    id: 'alone',
    label: 'Alone',
    color: '#94a3b8',
    priority: 1,
    keywords: ['alone', 'lonely', 'loneliness', 'solitude', 'empty', 'silence', 'silent', 'quiet'],
    svg: '<circle cx="12" cy="12" r="8.2" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3.5 3.5" fill="none"/><circle cx="12" cy="12" r="2.6" fill="currentColor"/>',
  },
  {
    id: 'hope',
    label: 'Hope',
    color: '#fde047',
    priority: 2,
    keywords: ['hope', 'hoping', 'faith', 'believe', 'believing', 'trust', 'pray', 'praying', 'prayer', 'bless'],
    svg: '<path d="M12 3v18M5.5 9.5h13" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="9.5" r="2.5" fill="currentColor"/>',
  },
  {
    id: 'memory',
    label: 'Memory',
    color: '#93c5fd',
    priority: 2,
    keywords: ['remember', 'memory', 'memories', 'forget', 'forgetting', 'forgotten', 'nostalgia', 'yesterday'],
    svg: '<path d="M4.5 12a7.5 7.5 0 1 1 2.2 5.3" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/><path d="M4.5 7.5v4.8h4.8" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="12" cy="12" r="2.1" fill="currentColor"/>',
  },
  {
    id: 'fear',
    label: 'Pulse',
    color: '#f87171',
    priority: 2,
    keywords: ['afraid', 'fear', 'scared', 'terrified', 'trembling', 'shiver', 'panic', 'nervous', 'anxious'],
    svg: '<path d="M2.5 12h4l2.4-6.2 3.4 12.4 2.8-8.2 2 2h4.4" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  },
  {
    id: 'rage',
    label: 'Scream',
    color: '#ef4444',
    priority: 2,
    keywords: ['mad', 'angry', 'rage', 'hate', 'fury', 'scream', 'screaming', 'shout', 'shouting', 'loud', 'crazy', 'insane', 'wild'],
    svg: '<polygon points="12,2.4 14.5,7.8 20.4,6.4 17.2,11.6 21.4,15.8 15.2,16.4 14,21.6 10.6,17.2 4.6,19 7.2,13.4 2.8,9.4 8.8,8.4" fill="currentColor"/>',
  },
  {
    id: 'peace',
    label: 'Breathe',
    color: '#5eead4',
    priority: 2,
    keywords: ['peace', 'calm', 'breathe', 'breath', 'breathing', 'gentle', 'soft', 'softly', 'heal', 'healing'],
    svg: '<path d="M4 15.5c2.2-5 6.8-8.8 15.5-10.5-1.2 8.2-4.8 12.8-10.5 13.8-2 .4-3.7-.7-5-3.3z" fill="currentColor"/><path d="M4.5 19.5L13 11" stroke="#07070a" stroke-width="1.5" stroke-linecap="round" opacity="0.5"/>',
  },
  {
    id: 'ring',
    label: 'Promise',
    color: '#facc15',
    priority: 3,
    keywords: ['promise', 'swear', 'vow', 'ring', 'rings', 'marry', 'wedding', 'forever'],
    svg: '<circle cx="12" cy="14" r="6" stroke="currentColor" stroke-width="2.1" fill="none"/><polygon points="12,3.2 15.2,6.2 12,8.4 8.8,6.2" fill="currentColor"/>',
  },

  // ---- Elements & Nature ---------------------------------------------------
  {
    id: 'fire',
    label: 'Fire',
    color: '#fb923c',
    priority: 3,
    keywords: ['fire', 'burn', 'burning', 'burned', 'burnt', 'flame', 'flames', 'hot', 'heat', 'blaze', 'blazing', 'spark', 'sparks', 'inferno', 'hell'],
    svg: '<path d="M12.6 2.5c.8 3.2-1.8 5.2-1.8 7.5 0 1.4 1.1 2.2 2.2 2.2 1.8 0 2.9-1.9 2.6-4.1 2.8 2.1 4.2 5.2 3.8 8.3-.5 3.3-3.5 5.4-7.2 5.4-4 0-7.2-2.7-7.2-6.8 0-4.3 3.4-7.6 7.6-12.5z" fill="currentColor"/>',
  },
  {
    id: 'rain',
    label: 'Rain',
    color: '#38bdf8',
    priority: 3,
    keywords: ['rain', 'raining', 'rainy', 'storm', 'storms', 'stormy', 'pour', 'pouring', 'drizzle', 'umbrella'],
    svg: '<path d="M6.8 14h10.1a3.6 3.6 0 0 0 .5-7.15A4.8 4.8 0 0 0 8.1 5.9 3.3 3.3 0 0 0 6.8 14z" fill="currentColor"/><path d="M8.5 16.8l-1.4 3.4M13 16.8l-1.4 3.4M17.2 16.8l-1.4 3.4" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
  },
  {
    id: 'lightning',
    label: 'Lightning',
    color: '#facc15',
    priority: 3,
    keywords: ['lightning', 'thunder', 'electric', 'electricity', 'shock', 'volt', 'power', 'energy', 'strike', 'flash', 'flashing', 'charge'],
    svg: '<polygon points="13.8,2.2 5.4,13.4 11.4,13.4 9.8,21.8 18.6,10.2 12.6,10.2" fill="currentColor"/>',
  },
  {
    id: 'ice',
    label: 'Ice',
    color: '#67e8f9',
    priority: 3,
    keywords: ['ice', 'icy', 'cold', 'colder', 'freeze', 'freezing', 'frozen', 'snow', 'snowing', 'winter', 'frost', 'chill'],
    svg: '<path d="M12 2.5v19M3.8 7.2l16.4 9.6M20.2 7.2L3.8 16.8" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><path d="M9.8 4.6L12 6.8l2.2-2.2M9.8 19.4L12 17.2l2.2 2.2M4.8 10l2.6-.7-.7-2.6M19.2 14l-2.6.7.7 2.6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  },
  {
    id: 'ocean',
    label: 'Wave',
    color: '#38bdf8',
    priority: 3,
    keywords: ['ocean', 'sea', 'wave', 'waves', 'water', 'river', 'tide', 'tides', 'drown', 'drowning', 'deep', 'deeper', 'swim', 'swimming', 'beach', 'shore'],
    svg: '<path d="M2.5 10.5c2.2 0 2.8-2.2 4.8-2.2s2.6 2.2 4.7 2.2 2.7-2.2 4.7-2.2 2.6 2.2 4.8 2.2" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" fill="none"/><path d="M2.5 16c2.2 0 2.8-2.2 4.8-2.2s2.6 2.2 4.7 2.2 2.7-2.2 4.7-2.2 2.6 2.2 4.8 2.2" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" opacity="0.78" fill="none"/>',
  },
  {
    id: 'wind',
    label: 'Wind',
    color: '#bae6fd',
    priority: 2,
    keywords: ['wind', 'winds', 'blow', 'blowing', 'breeze', 'air', 'hurricane', 'tornado', 'drift', 'drifting'],
    svg: '<path d="M3 9.5h11.5a2.5 2.5 0 1 0-2.4-3.2M3 13.5h15a2.5 2.5 0 1 1-2.4 3.2M3 17.5h8.2" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/>',
  },
  {
    id: 'rose',
    label: 'Flower',
    color: '#fb7185',
    priority: 3,
    keywords: ['rose', 'roses', 'flower', 'flowers', 'bloom', 'blooming', 'blossom', 'petal', 'petals', 'garden', 'daisy', 'lily'],
    svg: '<circle cx="12" cy="9.5" r="2.2" fill="currentColor"/><circle cx="12" cy="5.5" r="2.4" fill="currentColor" opacity="0.82"/><circle cx="15.8" cy="8.2" r="2.4" fill="currentColor" opacity="0.82"/><circle cx="8.2" cy="8.2" r="2.4" fill="currentColor" opacity="0.82"/><circle cx="14.4" cy="12.2" r="2.3" fill="currentColor" opacity="0.82"/><circle cx="9.6" cy="12.2" r="2.3" fill="currentColor" opacity="0.82"/><path d="M12 13.8v7.4M12 17.5c2.2-1.3 3.6-1 4.4-.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/>',
  },
  {
    id: 'leaf',
    label: 'Nature',
    color: '#4ade80',
    priority: 2,
    keywords: ['tree', 'trees', 'forest', 'woods', 'leaf', 'leaves', 'summer', 'spring', 'autumn', 'green', 'nature', 'earth'],
    svg: '<path d="M19.5 4.5C12 4.5 6.5 8.2 5.2 15.8c-.2 1.2.8 2.2 2 2 7.6-1.3 11.3-6.8 12.3-13.3z" fill="currentColor"/><path d="M5 19l9.5-9.5" stroke="#07070a" stroke-width="1.6" stroke-linecap="round" opacity="0.5"/>',
  },
  {
    id: 'mountain',
    label: 'Peak',
    color: '#94a3b8',
    priority: 2,
    keywords: ['mountain', 'mountains', 'peak', 'summit', 'valley', 'cliff', 'stone', 'rock', 'hills', 'hill'],
    svg: '<polygon points="2.5,19 10.2,6 15.5,14.5 18.2,10.5 21.8,19" fill="currentColor"/>',
  },
  {
    id: 'smoke',
    label: 'Haze',
    color: '#cbd5e1',
    priority: 2,
    keywords: ['smoke', 'smoking', 'haze', 'fog', 'mist', 'fade', 'fading', 'faded', 'vanish', 'dust', 'ash', 'ashes'],
    svg: '<path d="M7.5 19c0-2.5 2.5-2.5 2.5-5s-2.5-2.5-2.5-5M13 19c0-2.5 2.5-2.5 2.5-5s-2.5-2.5-2.5-5M17.8 17c0-2 1.8-2 1.8-4s-1.8-2-1.8-4" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" fill="none"/>',
  },
  {
    id: 'drink',
    label: 'Toast',
    color: '#c084fc',
    priority: 2,
    keywords: ['poison', 'toxic', 'wine', 'drink', 'drinking', 'drunk', 'bottle', 'whiskey', 'champagne', 'cup', 'glass', 'toast', 'party'],
    svg: '<path d="M6.5 4h11l-1.2 6.2a4.4 4.4 0 0 1-8.6 0L6.5 4z" fill="currentColor"/><path d="M12 13.8V20M8.5 20h7" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  },
  {
    id: 'blood',
    label: 'Crimson',
    color: '#ef4444',
    priority: 2,
    keywords: ['blood', 'bleed', 'bleeding', 'veins', 'vein', 'scarlet', 'crimson'],
    svg: '<path d="M12 3.2C8.8 7.8 6.2 11.4 6.2 14.8a5.8 5.8 0 0 0 11.6 0c0-3.4-2.6-7-5.8-11.6z" fill="currentColor"/>',
  },

  // ---- Time & Motion -------------------------------------------------------
  {
    id: 'time',
    label: 'Time',
    color: '#fbbf24',
    priority: 3,
    keywords: ['time', 'times', 'clock', 'clocks', 'hour', 'hours', 'minute', 'minutes', 'second', 'seconds', 'midnight', 'wait', 'waiting', 'waited', 'thousand', 'years', 'year', 'century', 'forever', 'late', 'never', 'always'],
    svg: '<path d="M7 3.5h10M7 20.5h10M8.5 3.5v3.2c0 2 3.5 3.6 3.5 5.3s-3.5 3.3-3.5 5.3v3.2M15.5 3.5v3.2c0 2-3.5 3.6-3.5 5.3s3.5 3.3 3.5 5.3v3.2" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none"/><polygon points="9.6,18.5 14.4,18.5 12,15.5" fill="currentColor"/>',
  },
  {
    id: 'speed',
    label: 'Speed',
    color: '#38bdf8',
    priority: 2,
    keywords: ['run', 'running', 'ran', 'fast', 'faster', 'speed', 'rush', 'rushing', 'chase', 'chasing', 'race', 'racing', 'escape', 'escaping'],
    svg: '<path d="M4 7l5 5-5 5M10.5 7l5 5-5 5M17 7l4 5-4 5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  },
  {
    id: 'wings',
    label: 'Fly',
    color: '#e2e8f0',
    priority: 3,
    keywords: ['fly', 'flying', 'flew', 'flight', 'wing', 'wings', 'bird', 'birds', 'soar', 'soaring', 'high', 'higher', 'float', 'floating', 'butterfly'],
    svg: '<path d="M4 18.5c2.2-7.8 8.2-12.5 16.5-13.5-1.4 3.4-3.7 5.6-6.8 6.8 2.1.5 3.6.2 4.8-.2-1.8 3.2-4.6 4.8-8.2 5.2-2.2.2-4.4.8-6.3 1.7z" fill="currentColor"/>',
  },
  {
    id: 'fall',
    label: 'Falling',
    color: '#fb7185',
    priority: 2,
    keywords: ['fall', 'falling', 'fell', 'drop', 'dropping', 'dropped', 'sink', 'sinking', 'crash', 'crashing', 'down'],
    svg: '<path d="M6 6l12 12M18 10v8h-8" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  },
  {
    id: 'dance',
    label: 'Dance',
    color: '#f472b6',
    priority: 3,
    keywords: ['dance', 'dancing', 'danced', 'dancer', 'groove', 'rhythm', 'beat', 'beats', 'move', 'moving', 'spin', 'spinning', 'disco', 'club'],
    svg: '<path d="M9.5 17.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19.5 15.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z" fill="currentColor"/><path d="M9.5 17.5V6.5l10-2v11" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  },
  {
    id: 'step',
    label: 'Closer',
    color: '#34d399',
    priority: 2,
    keywords: ['step', 'steps', 'walk', 'walking', 'closer', 'distance', 'miles', 'mile', 'journey', 'path', 'away', 'home'],
    svg: '<path d="M4.5 12h14M13.5 6.5L19 12l-5.5 5.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="5" cy="12" r="1.8" fill="currentColor"/>',
  },
  {
    id: 'loop',
    label: 'Again',
    color: '#67e8f9',
    priority: 1,
    keywords: ['again', 'round', 'around', 'circle', 'circles', 'repeat', 'turn', 'turning', 'rewind', 'cycle', 'endless'],
    svg: '<path d="M18.5 8.5A7.2 7.2 0 0 0 5.4 9.5M5.5 15.5a7.2 7.2 0 0 0 13.1-1" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/><path d="M18.5 4.8v3.9h-3.9M5.5 19.2v-3.9h3.9" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  },
  {
    id: 'rise',
    label: 'Rise',
    color: '#4ade80',
    priority: 2,
    keywords: ['rise', 'rising', 'climb', 'climbing', 'top', 'above', 'lift', 'jump', 'jumping', 'leap', 'elevate'],
    svg: '<path d="M6 18L18 6M10 6h8v8" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  },
  {
    id: 'door',
    label: 'Portal',
    color: '#cbd5e1',
    priority: 2,
    keywords: ['door', 'doors', 'open', 'window', 'windows', 'wall', 'walls', 'bridge', 'edge', 'gate'],
    svg: '<path d="M6.5 20.5V8.5a5.5 5.5 0 0 1 11 0v12" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/><path d="M4 20.5h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="14.2" cy="13.5" r="1.2" fill="currentColor"/>',
  },
  {
    id: 'boom',
    label: 'Burst',
    color: '#fb923c',
    priority: 3,
    keywords: ['explode', 'explosion', 'boom', 'bang', 'smash', 'break', 'breaking', 'broke', 'crack', 'blast', 'firework', 'fireworks'],
    svg: '<path d="M12 2.5v4.5M12 17v4.5M2.5 12H7M17 12h4.5M5.3 5.3l3.2 3.2M15.5 15.5l3.2 3.2M18.7 5.3l-3.2 3.2M8.5 15.5l-3.2 3.2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="12" r="2.6" fill="currentColor"/>',
  },

  // ---- Imagery, Objects & Vibe ---------------------------------------------
  {
    id: 'eye',
    label: 'Eyes',
    color: '#67e8f9',
    priority: 3,
    keywords: ['eye', 'eyes', 'look', 'looking', 'looked', 'see', 'seeing', 'saw', 'watch', 'watching', 'vision', 'blind', 'stare', 'staring', 'sight'],
    svg: '<path d="M2.2 12C4.6 7.6 8 5.5 12 5.5S19.4 7.6 21.8 12c-2.4 4.4-5.8 6.5-9.8 6.5S4.6 16.4 2.2 12z" stroke="currentColor" stroke-width="1.9" fill="none"/><circle cx="12" cy="12" r="3.2" fill="currentColor"/>',
  },
  {
    id: 'crown',
    label: 'Crown',
    color: '#fbbf24',
    priority: 3,
    keywords: ['crown', 'king', 'kings', 'queen', 'queens', 'royal', 'throne', 'prince', 'princess', 'reign', 'empire', 'boss'],
    svg: '<path d="M3.5 17.5L5.2 7.5l4.4 4 2.4-5.2 2.4 5.2 4.4-4 1.7 10z" fill="currentColor"/><rect x="4" y="18.8" width="16" height="2" rx="1" fill="currentColor"/>',
  },
  {
    id: 'diamond',
    label: 'Diamond',
    color: '#67e8f9',
    priority: 3,
    keywords: ['diamond', 'diamonds', 'money', 'gold', 'golden', 'rich', 'wealth', 'jewel', 'jewels', 'cash', 'dollar', 'dollars', 'luxury', 'treasure', 'crystal', 'silver', 'priceless'],
    svg: '<polygon points="6.5,4.5 17.5,4.5 21.5,9.8 12,20.5 2.5,9.8" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="none"/><path d="M2.8 9.8h18.4M8.5 4.8l3.5 15.2 3.5-15.2" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" fill="none"/>',
  },
  {
    id: 'night',
    label: 'Night',
    color: '#a78bfa',
    priority: 2,
    keywords: ['night', 'nights', 'tonight', 'dark', 'darkness', 'black', 'shadow', 'shadows', 'midnight'],
    svg: '<path d="M17.5 15a6.5 6.5 0 0 1-8.5-8.5 6.8 6.8 0 1 0 8.5 8.5z" fill="currentColor"/><path d="M16.8 4.2l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" fill="currentColor"/>',
  },
  {
    id: 'light',
    label: 'Light',
    color: '#fde047',
    priority: 3,
    keywords: ['light', 'lights', 'shine', 'shining', 'shines', 'glow', 'glowing', 'bright', 'brighter', 'neon', 'beam', 'halo', 'candle', 'lamp', 'ray', 'rays'],
    svg: '<path d="M9.5 16.5h5M10 19.5h4M8.5 14c-1.5-1.1-2.5-2.8-2.5-4.8a6 6 0 1 1 12 0c0 2-1 3.7-2.5 4.8-.6.5-1 1.2-1 2h-5c0-.8-.4-1.5-1-2z" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  },
  {
    id: 'music',
    label: 'Music',
    color: '#f472b6',
    priority: 3,
    keywords: ['music', 'song', 'songs', 'sing', 'singing', 'sang', 'melody', 'voice', 'sound', 'sounds', 'radio', 'guitar', 'piano', 'chorus', 'verse', 'symphony', 'stereo', 'volume', 'headphones'],
    svg: '<circle cx="8.5" cy="17.5" r="3" fill="currentColor"/><path d="M11.5 17.5V5.2l7.5-1.7v4.4l-7.5 1.7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  },
  {
    id: 'phone',
    label: 'Call',
    color: '#4ade80',
    priority: 3,
    keywords: ['phone', 'call', 'calling', 'called', 'text', 'texting', 'message', 'screen', 'signal', 'dial', 'number'],
    svg: '<rect x="7" y="2.8" width="10" height="18.4" rx="2.2" stroke="currentColor" stroke-width="1.9" fill="none"/><circle cx="12" cy="17.8" r="1.1" fill="currentColor"/><path d="M10.2 5.6h3.6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  },
  {
    id: 'car',
    label: 'Drive',
    color: '#fb923c',
    priority: 3,
    keywords: ['car', 'cars', 'drive', 'driving', 'drove', 'road', 'roads', 'highway', 'street', 'streets', 'ride', 'riding', 'wheel', 'wheels', 'engine', 'traffic', 'convertible'],
    svg: '<path d="M4.2 14.5l1.6-4.5A2.5 2.5 0 0 1 8.2 8.4h7.6a2.5 2.5 0 0 1 2.4 1.6l1.6 4.5v3.3h-2v-1.3H6.2v1.3h-2z" fill="currentColor"/><circle cx="7.4" cy="14" r="1.3" fill="#07070a"/><circle cx="16.6" cy="14" r="1.3" fill="#07070a"/>',
  },
  {
    id: 'ghost',
    label: 'Ghost',
    color: '#c4b5fd',
    priority: 3,
    keywords: ['ghost', 'ghosts', 'haunt', 'haunted', 'haunting', 'phantom', 'monster', 'monsters', 'demon', 'demons', 'devil'],
    svg: '<path d="M5.5 20V11a6.5 6.5 0 0 1 13 0v9l-2.2-1.8-2.2 1.8-2.1-1.8-2.1 1.8-2.2-1.8z" fill="currentColor"/><circle cx="9.6" cy="11" r="1.2" fill="#07070a"/><circle cx="14.4" cy="11" r="1.2" fill="#07070a"/>',
  },
  {
    id: 'city',
    label: 'City',
    color: '#60a5fa',
    priority: 2,
    keywords: ['city', 'cities', 'town', 'skyline', 'downtown', 'building', 'buildings', 'subway', 'train', 'tower', 'rooftop'],
    svg: '<path d="M3 20.5h18M5 20.5V9.5h4.5v11M9.5 20.5V4.5h5.5v16M15 20.5V11h4v9.5" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" fill="none"/>',
  },
  {
    id: 'key',
    label: 'Key',
    color: '#fbbf24',
    priority: 3,
    keywords: ['key', 'keys', 'lock', 'locked', 'unlock', 'secret', 'secrets', 'hidden', 'truth', 'mystery'],
    svg: '<circle cx="8.5" cy="12" r="4.2" stroke="currentColor" stroke-width="2" fill="none"/><path d="M12.7 12H21M18 12v3M20.5 12v2.2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  },
  {
    id: 'shield',
    label: 'Fight',
    color: '#f87171',
    priority: 2,
    keywords: ['fight', 'fighting', 'war', 'battle', 'soldier', 'warrior', 'armor', 'shield', 'save', 'hero', 'strong', 'stronger', 'brave', 'bullet', 'gun'],
    svg: '<path d="M12 3l7.2 3v5.4c0 4.6-3 8.1-7.2 9.6-4.2-1.5-7.2-5-7.2-9.6V6z" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" fill="none"/><path d="M12 7.5v8.5M8.8 11.2h6.4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  },
  {
    id: 'camera',
    label: 'Scene',
    color: '#f472b6',
    priority: 2,
    keywords: ['picture', 'pictures', 'photo', 'camera', 'frame', 'movie', 'film', 'scene', 'spotlight', 'stage', 'polaroid', 'cinema'],
    svg: '<rect x="3.5" y="6.5" width="17" height="12.5" rx="2.4" stroke="currentColor" stroke-width="1.9" fill="none"/><circle cx="12" cy="12.8" r="3.2" fill="currentColor"/><path d="M8.5 6.5l1.2-2.2h4.6l1.2 2.2" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="none"/>',
  },
  {
    id: 'mirror',
    label: 'Mirror',
    color: '#bae6fd',
    priority: 2,
    keywords: ['mirror', 'mirrors', 'reflection', 'reflect', 'glass', 'mask', 'face', 'faces'],
    svg: '<polygon points="12,3 20,12 12,21 4,12" stroke="currentColor" stroke-width="1.9" fill="none"/><path d="M12 3v18" stroke="currentColor" stroke-width="1.5" opacity="0.65"/><path d="M9.5 8.5l-2.5 3.5 2.5 3.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  },
  {
    id: 'letter',
    label: 'Words',
    color: '#fde68a',
    priority: 2,
    keywords: ['letter', 'letters', 'write', 'writing', 'wrote', 'story', 'stories', 'book', 'page', 'pages', 'words', 'word', 'name', 'poem', 'diary'],
    svg: '<rect x="5" y="3.5" width="14" height="17" rx="2" stroke="currentColor" stroke-width="1.9" fill="none"/><path d="M8.5 8.5h7M8.5 12.2h7M8.5 15.8h4.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  },
  {
    id: 'touch',
    label: 'Touch',
    color: '#f9a8d4',
    priority: 2,
    keywords: ['hand', 'hands', 'touch', 'touching', 'reach', 'reaching', 'hold', 'holding', 'fingers', 'arms', 'embrace', 'hug'],
    svg: '<circle cx="12" cy="12" r="2.8" fill="currentColor"/><circle cx="12" cy="12" r="6" stroke="currentColor" stroke-width="1.6" opacity="0.72" fill="none"/><circle cx="12" cy="12" r="9.2" stroke="currentColor" stroke-width="1.2" stroke-dasharray="3 3" opacity="0.45" fill="none"/>',
  },
  {
    id: 'ember',
    label: 'Fade',
    color: '#fb7185',
    priority: 2,
    keywords: ['die', 'died', 'dying', 'dead', 'death', 'goodbye', 'farewell', 'end', 'ending', 'over', 'gone', 'grave'],
    svg: '<path d="M12 3.5l1.8 5.2L19 10.5l-5.2 1.8L12 17.5l-1.8-5.2L5 10.5l5.2-1.8z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="none"/><circle cx="12" cy="10.5" r="1.6" fill="currentColor"/><path d="M12 18.8v2.4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" opacity="0.6"/>',
  },
  {
    id: 'trophy',
    label: 'Glory',
    color: '#facc15',
    priority: 3,
    keywords: ['win', 'winning', 'winner', 'champion', 'victory', 'trophy', 'glory', 'famous', 'fame', 'legend', 'gold'],
    svg: '<path d="M7.5 4.5h9v5a4.5 4.5 0 0 1-9 0v-5z" fill="currentColor"/><path d="M7.5 6.5H5a2 2 0 0 0 0 4h2.5M16.5 6.5H19a2 2 0 0 1 0 4h-2.5M12 14v4.5M8.5 19.5h7" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" fill="none"/>',
  },
  {
    id: 'clock',
    label: 'Midnight',
    color: '#93c5fd',
    priority: 2,
    keywords: ['tonight', 'today', 'tomorrow', 'moment', 'moments', 'now', 'soon', 'early', 'week', 'month'],
    svg: '<circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.9" fill="none"/><path d="M12 7.2V12l3.4 2.2" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  },
  {
    id: 'radio',
    label: 'Signal',
    color: '#34d399',
    priority: 2,
    keywords: ['echo', 'echoes', 'wave', 'frequency', 'channel', 'broadcast', 'static', 'vibe', 'vibes'],
    svg: '<circle cx="12" cy="12" r="2.2" fill="currentColor"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M4.8 4.8a10.2 10.2 0 0 0 0 14.4M19.2 4.8a10.2 10.2 0 0 1 0 14.4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/>',
  },
  {
    id: 'anchor',
    label: 'Stay',
    color: '#67e8f9',
    priority: 2,
    keywords: ['stay', 'staying', 'anchor', 'heavy', 'gravity', 'ground', 'grounded', 'hold'],
    svg: '<circle cx="12" cy="5.8" r="2.2" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M12 8v12M8.5 11.2h7M5.5 14.5a6.5 6.5 0 0 0 13 0" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" fill="none"/>',
  },
  {
    id: 'ribbon',
    label: 'Sweet',
    color: '#f472b6',
    priority: 2,
    keywords: ['sweet', 'sugar', 'candy', 'honey', 'cherry', 'velvet', 'silk', 'pretty', 'beautiful', 'gorgeous', 'beauty'],
    svg: '<path d="M12 4.2l2.1 5.1 5.4.5-4.1 3.5 1.3 5.3-4.7-2.8-4.7 2.8 1.3-5.3-4.1-3.5 5.4-.5z" fill="currentColor"/>',
  },
  {
    id: 'coffee',
    label: 'Warm',
    color: '#f59e0b',
    priority: 2,
    keywords: ['coffee', 'morning', 'warm', 'warmth', 'tea', 'cafe', 'sunday', 'cozy'],
    svg: '<path d="M5 9.5h10.5v5.8a4.2 4.2 0 0 1-4.2 4.2H9.2A4.2 4.2 0 0 1 5 15.3V9.5z" fill="currentColor"/><path d="M15.5 10.8h2a2.2 2.2 0 0 1 0 4.4h-2M8 6.5c0-1 .8-1.4.8-2.4M12 6.5c0-1 .8-1.4.8-2.4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/>',
  },
  {
    id: 'ticket',
    label: 'Escape',
    color: '#fb923c',
    priority: 2,
    keywords: ['plane', 'airplane', 'jet', 'airport', 'ticket', 'suitcase', 'paris', 'tokyo', 'london', 'california', 'miami', 'island'],
    svg: '<path d="M21 15.5v-2.2l-7.2-4.2V4.5a1.8 1.8 0 0 0-3.6 0v4.6L3 13.3v2.2l7.2-2.2v4.6l-2.2 1.5v1.5l4-1 4 1v-1.5l-2.2-1.5v-4.6z" fill="currentColor"/>',
  },
  {
    id: 'headphones',
    label: 'Stereo',
    color: '#a78bfa',
    priority: 2,
    keywords: ['listen', 'listening', 'hear', 'hearing', 'heard', 'whisper', 'whispering', 'bass', 'speaker', 'speakers'],
    svg: '<path d="M4.5 13.5v-1.2a7.5 7.5 0 0 1 15 0v1.2" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/><rect x="3.5" y="13" width="3.5" height="6" rx="1.6" fill="currentColor"/><rect x="17" y="13" width="3.5" height="6" rx="1.6" fill="currentColor"/>',
  },
  {
    id: 'magnet',
    label: 'Pull',
    color: '#ff4d6d',
    priority: 2,
    keywords: ['pull', 'pulling', 'magnet', 'magnetic', 'closer', 'drawn', 'addicted', 'obsessed', 'gravity'],
    svg: '<path d="M6 4.5v7.2a6 6 0 0 0 12 0V4.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" fill="none"/><path d="M4.8 7.8h2.4M16.8 7.8h2.4" stroke="#07070a" stroke-width="1.6" opacity="0.55"/>',
  },
  {
    id: 'infinity',
    label: 'Forever',
    color: '#67e8f9',
    priority: 3,
    keywords: ['infinity', 'infinite', 'eternal', 'eternity', 'ever', 'limitless', 'endless'],
    svg: '<path d="M18.2 8.5a3.5 3.5 0 1 1 0 7c-2.6 0-4.4-2.3-6.2-3.5-1.8-1.2-3.6-3.5-6.2-3.5a3.5 3.5 0 1 0 0 7c2.6 0 4.4-2.3 6.2-3.5 1.8-1.2 3.6-3.5 6.2-3.5z" stroke="currentColor" stroke-width="2.1" fill="none"/>',
  },
  {
    id: 'candle',
    label: 'Glow',
    color: '#fbbf24',
    priority: 2,
    keywords: ['gold', 'golden', 'amber', 'ember', 'glow', 'warmth', 'lantern', 'torch'],
    svg: '<path d="M12 3.2c1.6 2 2.4 3.5 2.4 4.8a2.4 2.4 0 1 1-4.8 0c0-1.3.8-2.8 2.4-4.8z" fill="currentColor"/><rect x="8.5" y="11.8" width="7" height="8.7" rx="1.2" stroke="currentColor" stroke-width="1.8" fill="none"/>',
  },
]

const KEYWORD_MAP = new Map<string, MographIcon>()
for (const def of ICON_DEFS) {
  const icon: MographIcon = {
    id: def.id,
    label: def.label,
    color: def.color,
    priority: def.priority,
    svg: def.svg,
  }
  for (const kw of def.keywords) {
    // First (higher-specificity) registration wins on overlapping words
    if (!KEYWORD_MAP.has(kw)) {
      KEYWORD_MAP.set(kw, icon)
    }
  }
}

function normalizeWord(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '')
    .replace(/'s$/i, '')
  return cleaned
}

export function matchLyricIcon(word: string): MographIcon | null {
  const key = normalizeWord(word)
  if (!key || key.length < 3) return null
  const direct = KEYWORD_MAP.get(key)
  if (direct) return direct
  // Simple plural fallback ("hearts" -> "heart", "flames" -> "flame")
  if (key.endsWith('s') && key.length > 4) {
    const singular = KEYWORD_MAP.get(key.slice(0, -1))
    if (singular) return singular
  }
  return null
}

/**
 * Picks up to `maxIcons` (1 for short lines, up to 2 for longer lines) distinct semantic icons
 * across a lyric line's words, prioritizing vivid imagery and avoiding adjacent clutter.
 */
export function assignLineIcons(words: readonly string[]): (MographIcon | null)[] {
  const out: (MographIcon | null)[] = new Array(words.length).fill(null)
  const maxIcons = words.length <= 3 ? 1 : 2

  const candidates: { idx: number; icon: MographIcon; score: number }[] = []
  for (let i = 0; i < words.length; i++) {
    const icon = matchLyricIcon(words[i])
    if (!icon) continue
    // Slight preference for words further into the line (punchlines) and higher priority icons
    const score = icon.priority * 10 + (i === words.length - 1 ? 2 : 0) + Math.min(3, words[i].length * 0.2)
    candidates.push({ idx: i, icon, score })
  }

  candidates.sort((a, b) => b.score - a.score)

  const usedIds = new Set<string>()
  const pickedIdx: number[] = []

  for (const c of candidates) {
    if (pickedIdx.length >= maxIcons) break
    if (usedIds.has(c.icon.id)) continue
    // Keep icons spaced apart so two badges never collide visually
    if (words.length >= 4 && pickedIdx.some((p) => Math.abs(p - c.idx) <= 1)) continue
    out[c.idx] = c.icon
    usedIds.add(c.icon.id)
    pickedIdx.push(c.idx)
  }

  return out
}
