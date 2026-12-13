/**
 * 键指如飞 TypeQuest — 五级词库 (words.js)
 *
 * 职责：
 *  - 按难度级别提供练习内容（L1 主键位字母 → L5 短句）
 *  - 统一接口 stream(level, count) 生成练习字符流
 *  - 词汇面向 10-12 岁中国小学生：常见动物 / 颜色 / 学校 / 家庭主题
 *
 * 约定：全部小写（打字入门惯例，避免 Shift 复杂度；Shift 练习留到后续版本）
 *
 * 依赖：无
 */
(function () {
  'use strict';

  /* ============ L1：主键位字母（基准键 ASDF JKL） ============ */
  var HOME_KEYS = ['a', 's', 'd', 'f', 'j', 'k', 'l'];

  /* ============ L2：全键盘字母 ============ */
  var ALL_LETTERS = 'abcdefghijklmnopqrstuvwxyz'.split('');

  /* ============ L3：短单词（3-4 字母） ============ */
  var SHORT_WORDS = [
    'cat', 'dog', 'sun', 'run', 'big', 'red', 'hat', 'map', 'pen', 'cup',
    'box', 'pig', 'bed', 'bag', 'car', 'bus', 'egg', 'arm', 'ear', 'eye',
    'boy', 'fly', 'fun', 'hot', 'ice', 'jam', 'key', 'leg', 'man', 'net',
    'owl', 'cow', 'ant', 'sit', 'top', 'use', 'van', 'web', 'yes', 'zoo',
    'fish', 'star', 'tree', 'book', 'cake', 'milk', 'ball', 'bird', 'frog',
    'duck', 'bear', 'rice', 'rain', 'snow', 'wind', 'hand', 'head', 'foot',
    'girl', 'kite', 'lake', 'jump', 'sing', 'play', 'read', 'walk', 'talk',
    'food', 'home', 'time', 'name', 'door', 'moon', 'nest', 'leaf', 'ship'
  ];

  /* ============ L4：常用单词（5-8 字母） ============ */
  var COMMON_WORDS = [
    'apple', 'house', 'water', 'happy', 'smile', 'dance', 'music', 'green',
    'yellow', 'orange', 'purple', 'white', 'black', 'brown', 'animal',
    'monkey', 'rabbit', 'tiger', 'zebra', 'panda', 'snake', 'horse',
    'school', 'friend', 'family', 'mother', 'father', 'sister', 'brother',
    'garden', 'flower', 'summer', 'winter', 'spring', 'season', 'morning',
    'evening', 'window', 'pencil', 'eraser', 'ruler', 'paper', 'picture',
    'teacher', 'student', 'library', 'reading', 'writing', 'spelling',
    'breakfast', 'lunch', 'dinner', 'banana', 'cherry', 'grapes', 'mango',
    'basket', 'bicycle', 'playground', 'homework', 'notebook', 'backpack'
  ].filter(function (w) { return w.length >= 5 && w.length <= 8; });

  /* ============ L5：短句（简单、正面、贴近孩子生活） ============ */
  var SENTENCES = [
    'the cat is on the mat',
    'i like to read books',
    'we can play outside',
    'my dog runs very fast',
    'she has a red hat',
    'the sun is bright today',
    'he likes green apples',
    'we go to school by bus',
    'the bird sings in the tree',
    'i can swim in summer',
    'my friend has a new bike',
    'the fish swims in water',
    'we read books every day',
    'the panda eats bamboo',
    'i love my happy family',
    'the stars shine at night',
    'she draws a big house',
    'we sing songs together',
    'the frog jumps very high',
    'my cat sleeps all day',
    'he plays football after school',
    'the flowers grow in spring',
    'i drink milk every morning',
    'we walk to the park',
    'the rabbit eats a carrot'
  ];

  /* ============ 工具 ============ */
  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  /** 从字符池生成不连续重复的字符序列 */
  function keyStream(pool, count) {
    var out = '';
    var prev = '';
    for (var i = 0; i < count; i++) {
      var c = pick(pool);
      var guard = 0;
      while (c === prev && guard < 5) { c = pick(pool); guard++; }
      out += c;
      prev = c;
    }
    return out;
  }

  /** 生成单词序列（空格分隔） */
  function wordStream(pool, count) {
    var words = [];
    var prev = '';
    for (var i = 0; i < count; i++) {
      var w = pick(pool);
      var guard = 0;
      while (w === prev && guard < 5) { w = pick(pool); guard++; }
      words.push(w);
      prev = w;
    }
    return words.join(' ');
  }

  /* ============ 对外接口 ============ */

  /**
   * 生成练习字符流
   * @param {number} level 难度 1-5
   * @param {number} [count] 期望规模（字符流为字符数；单词级为词数；句子级为句数），缺省自动
   * @returns {string}
   */
  function stream(level, count) {
    switch (level) {
      case 1:
        return keyStream(HOME_KEYS, count || 40);
      case 2:
        return keyStream(ALL_LETTERS, count || 48);
      case 3:
        return wordStream(SHORT_WORDS, count || 12);
      case 4:
        return wordStream(COMMON_WORDS, count || 10);
      case 5:
        return sentenceStream(count || 1);
      default:
        return keyStream(HOME_KEYS, count || 40);
    }
  }

  function sentenceStream(count) {
    var out = [];
    for (var i = 0; i < count; i++) out.push(pick(SENTENCES));
    return out.join('. ') + '.';
  }

  /**
   * 从短句中截取连续两词短语（数组）
   * 用途：气球/怪兽等游戏模式在 L5 的 Token（带空格，练习空格键）
   * @param {number} count 短语条数
   * @returns {string[]} 如 ["the cat", "is on"]
   */
  function phrases(count) {
    var out = [];
    for (var i = 0; i < (count || 1); i++) {
      var ws = pick(SENTENCES).split(' ');
      var start = Math.floor(Math.random() * (ws.length - 1));
      out.push(ws.slice(start, start + 2).join(' '));
    }
    return out;
  }

  /** 各级别元信息（家长面板/难度提示用） */
  function levelInfo(level) {
    return {
      1: { label: '主键位字母', pools: ['a s d f j k l'], example: 'asdf jkl' },
      2: { label: '全键盘字母', pools: ['a-z'], example: 'qmz wxv' },
      3: { label: '短单词', pools: [SHORT_WORDS.length + ' 个短单词'], example: 'cat dog sun' },
      4: { label: '常用单词', pools: [COMMON_WORDS.length + ' 个常用单词'], example: 'apple house water' },
      5: { label: '短句', pools: [SENTENCES.length + ' 个短句'], example: 'the cat is on the mat' }
    }[level] || null;
  }

  window.TQ = window.TQ || {};
  window.TQ.words = {
    stream: stream,
    levelInfo: levelInfo,
    phrases: phrases,
    HOME_KEYS: HOME_KEYS,
    ALL_LETTERS: ALL_LETTERS,
    SHORT_WORDS: SHORT_WORDS,
    COMMON_WORDS: COMMON_WORDS,
    SENTENCES: SENTENCES
  };
})();
