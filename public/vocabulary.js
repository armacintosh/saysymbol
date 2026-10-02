// Default vocabulary. Icons are resolved from the symbol API on first run and
// then cached in local storage, so boards work the same whichever provider is set.

export const CORE_WORDS = [
  { label: "I", query: "person", color: "yellow", speak: "I" },
  { label: "you", query: "people", color: "yellow" },
  { label: "want", query: "hand grabbing", color: "green" },
  { label: "more", query: "plus", color: "green" },
  { label: "stop", query: "stop", color: "red" },
  { label: "go", query: "arrow right", color: "green" },
  { label: "like", query: "heart", color: "blue" },
  { label: "not", query: "cancel", color: "red" },
  { label: "help", query: "helping hand", color: "red" },
  { label: "please", query: "praying hands", color: "purple" },
  { label: "thank you", query: "thank you", color: "purple" },
  { label: "yes", query: "check mark", color: "green" },
  { label: "no", query: "cross mark", color: "red" },
  { label: "finished", query: "finish flag", color: "orange" },
  { label: "again", query: "repeat", color: "orange" },
  { label: "my turn", query: "hand pointing", color: "yellow" },
  { label: "where", query: "map pin", color: "blue" },
  { label: "what", query: "question mark", color: "blue" },
  { label: "feel", query: "smiling face with hearts", color: "purple" },
  { label: "make", query: "hammer and wrench", color: "orange" },
];

export const FOLDERS = [
  {
    name: "Food & drink",
    query: "fork and knife",
    color: "green",
    tiles: [
      { label: "water", query: "glass of water" }, { label: "juice", query: "cup with straw" },
      { label: "milk", query: "glass of milk" }, { label: "coffee", query: "hot beverage" },
      { label: "apple", query: "red apple" }, "banana", { label: "bread", query: "bread loaf" },
      "pizza", "sandwich", { label: "rice", query: "cooked rice" },
      { label: "soup", query: "bowl with spoon" }, { label: "egg", query: "fried egg" },
      { label: "cheese", query: "cheese wedge" }, { label: "chicken", query: "poultry leg" },
      { label: "pasta", query: "spaghetti" }, "cookie", "ice cream",
      { label: "hungry", query: "drooling face" }, { label: "thirsty", query: "tongue" },
      { label: "snack", query: "popcorn" },
    ],
  },
  {
    name: "Feelings",
    query: "smiling face",
    color: "purple",
    tiles: [
      "happy", "sad", "angry", { label: "scared", query: "fearful face" }, "tired", "sick",
      "excited", "calm", "worried", { label: "lonely", query: "pensive face" },
      { label: "proud", query: "trophy" }, "confused", "bored", "love", "frustrated", "okay",
    ],
  },
  {
    name: "People",
    query: "family",
    color: "yellow",
    tiles: [
      "mom", "dad", "sister", "brother", { label: "grandma", query: "older woman" },
      { label: "grandpa", query: "older man" }, "friend", "teacher",
      "doctor", "nurse", "baby", "neighbour", "boss", "driver",
    ],
  },
  {
    name: "Actions",
    query: "running",
    color: "orange",
    tiles: [
      "eat", "drink", "sleep", "walk", "run", "sit", "stand", "play", "read",
      "write", "listen", "watch", "wash", "open", "close", "give", "take", "work", "rest",
    ],
  },
  {
    name: "Places",
    query: "city",
    color: "blue",
    tiles: [
      "home", "school", "work", "shop", "park", "hospital", "bathroom", "kitchen",
      "bedroom", "bus", "car", "train", "outside", "library", "restaurant", "beach",
    ],
  },
  {
    name: "Body & health",
    query: "stethoscope",
    color: "red",
    tiles: [
      "pain", "head", "stomach", "hand", "leg", "back", "throat", "ear", "eye",
      "tooth", "medicine", "hot", "cold", "dizzy", "breathe", "emergency",
    ],
  },
  {
    name: "Quick phrases",
    query: "speech bubble",
    color: "teal",
    tiles: [
      { label: "hello", query: "waving hand" },
      { label: "goodbye", query: "waving hand" },
      { label: "how are you?", query: "question" },
      { label: "my name is…", query: "name badge" },
      { label: "I need a break", query: "pause" },
      { label: "wait please", query: "hourglass" },
      { label: "I don't understand", query: "confused face" },
      { label: "say it again", query: "repeat" },
      { label: "I am okay", query: "ok hand" },
      { label: "call my family", query: "telephone" },
      { label: "too loud", query: "loud sound" },
      { label: "too fast", query: "fast forward" },
      { label: "thank you so much", query: "folded hands" },
      { label: "see you later", query: "wave" },
    ],
  },
  {
    name: "Time",
    query: "clock",
    color: "teal",
    tiles: [
      "now", "later", "today", "tomorrow", { label: "yesterday", query: "rewind" }, "morning", "afternoon",
      "night", "soon", "minute", "hour", "day", "week", "weekend",
    ],
  },
];

export const uid = () => Math.random().toString(36).slice(2, 10);

export function buildDefaultBoards() {
  const home = {
    id: "home",
    name: "Home",
    tiles: [
      ...CORE_WORDS.map((w) => ({
        id: uid(),
        label: w.label,
        speak: w.speak || w.label,
        query: w.query,
        color: w.color,
        symbol: null,
      })),
    ],
  };
  const boards = { home };
  for (const folder of FOLDERS) {
    const id = uid();
    boards[id] = {
      id,
      name: folder.name,
      tiles: folder.tiles.map((entry) => ({
        id: uid(),
        label: typeof entry === "string" ? entry : entry.label,
        speak: typeof entry === "string" ? entry : entry.speak || entry.label,
        query: typeof entry === "string" ? entry : entry.query,
        color: folder.color,
        symbol: null,
      })),
    };
    home.tiles.push({
      id: uid(),
      label: folder.name,
      speak: folder.name,
      query: folder.query,
      color: folder.color,
      symbol: null,
      folder: id,
    });
  }
  return boards;
}
