// The cover catalog and note links use these IDs. Reorder rows without changing the IDs.
// The picks array sets the four featured works. Row order in works sets the order in each group.
export const picks = ["04", "12", "07", "21"];
export const groups = {
  books: ["书籍", "Books"],
  films: ["电影", "Movies"],
  documentary: ["纪录片", "Documentaries"],
  anime: ["日本动画", "Anime"],
  animation: ["美国动画", "US animation"],
  talks: ["播客与演讲", "Podcasts & Talks"],
};
export const works = [
  // ID, group, Chinese and English titles, Chinese credit, optional English credit.
  ["01", "books", "沉默的大多数", "The Silent Majority", "王小波", "Wang Xiaobo"],
  ["02", "books", "胡适留学日记", "Hu Shih’s Diaries Abroad", "胡适", "Hu Shih"],
  ["03", "books", "认知天性", "Make It Stick", "Peter C. Brown 等", "Peter C. Brown et al."],
  ["04", "books", "我看见的世界", "The Worlds I See", "李飞飞", "Fei-Fei Li"],
  ["05", "books", "当下的力量", "The Power of Now", "Eckhart Tolle"],
  ["06", "books", "斯坦福大学人生设计课", "Designing Your Life", "Bill Burnett & Dave Evans"],
  ["07", "books", "世界上最快乐的人", "The Joy of Living", "咏给·明就仁波切", "Yongey Mingyur Rinpoche"],
  ["08", "books", "大脑的故事", "The Brain: The Story of You", "David Eagleman"],
  ["25", "books", "几何原本", "Euclid’s Elements", "欧几里得", "Euclid"],
  ["10", "books", "发现的乐趣", "The Pleasure of Finding Things Out", "Richard P. Feynman"],

  ["12", "films", "死亡诗社", "Dead Poets Society", "Peter Weir · 1989"],
  ["42", "films", "时空恋旅人", "About Time", "Richard Curtis · 2013"],
  ["13", "films", "黑客帝国", "The Matrix", "1999"],
  ["43", "films", "她", "Her", "Spike Jonze · 2013"],
  ["44", "films", "银翼杀手", "Blade Runner", "Ridley Scott · 1982"],
  ["45", "films", "银翼杀手 2049", "Blade Runner 2049", "Denis Villeneuve · 2017"],

  ["23", "documentary", "大脑的故事", "The Brain with David Eagleman", "David Eagleman · 2015"],

  ["14", "anime", "进击的巨人", "Attack on Titan", "進撃の巨人"],
  ["46", "anime", "秒速五厘米", "5 Centimeters per Second", "新海诚 · 2007", "Makoto Shinkai · 2007"],
  ["15", "anime", "你的名字。", "Your Name.", "新海诚 · 2016", "Makoto Shinkai · 2016"],
  ["16", "anime", "天气之子", "Weathering with You", "新海诚 · 2019", "Makoto Shinkai · 2019"],
  ["47", "anime", "声之形", "A Silent Voice", "山田尚子 · 2016", "Naoko Yamada · 2016"],
  ["48", "anime", "蓦然回首", "Look Back", "押山清高 · 2024", "Kiyotaka Oshiyama · 2024"],
  ["17", "anime", "葬送的芙莉莲", "Frieren: Beyond Journey’s End", "葬送のフリーレン"],
  ["49", "anime", "辉夜大小姐想让我告白", "Kaguya-sama: Love Is War", "かぐや様は告らせたい · 2019"],

  ["21", "animation", "瑞克和莫蒂", "Rick and Morty", "Rick and Morty", "瑞克和莫蒂"],
  ["22", "animation", "马男波杰克", "BoJack Horseman", "BoJack Horseman", "马男波杰克"],

  ["35", "talks", "WhynotTV Podcast", "WhynotTV Podcast", "何泰然"],
  ["36", "talks", "Lex Fridman Podcast", "Lex Fridman Podcast", "Lex Fridman"],
  [
    "37",
    "talks",
    "费曼访谈",
    "The Pleasure of Finding Things Out",
    "BBC Horizon · 发现的乐趣 · 1981",
    "Richard Feynman · BBC Horizon · 1981",
  ],
  [
    "38",
    "talks",
    "乔布斯访谈",
    "Steve Jobs: The Lost Interview",
    "史蒂夫·乔布斯：遗失的访谈",
    "Steve Jobs",
  ],
].map(([id, group, zh, en, credit, english = credit]) => ({
  id,
  group,
  title: [zh, en],
  credit: [credit, english],
}));
export const byId = new Map(works.map((w) => [w.id, w]));
export const featured = picks.map((id) => byId.get(id));

// Favorites groups both Blade Runner films. Only topic cards group both versions of The Brain.
export const bladeRunner = {
  title: ["银翼杀手系列", "Blade Runner Series"],
  credit: ["1982 · 2017", "1982 · 2017"],
  versions: [byId.get("44"), byId.get("45")],
  labels: [["原作", "Original"], ["2049", "2049"]],
};
export const brain = {
  title: ["大脑的故事", "The Brain"],
  versions: [byId.get("08"), byId.get("23")],
  labels: [["书", "Book"], ["纪录片", "Documentary"]],
};
export const mindWorks = [...brain.versions, byId.get("13")];
export const topicGroups = {
  meditation: ["05", "07"].map((id) => byId.get(id)),
  perception: mindWorks,
  consciousness: mindWorks,
};
export const referenced = { "thoughts/thought-experiments/虚假的体验": ["13", "21"] };
export const tints = {
  "04": "72 146 176",
  "05": "226 172 97",
  "07": "176 83 115",
  12: "205 137 94",
  17: "90 172 143",
  21: "111 179 227",
};
