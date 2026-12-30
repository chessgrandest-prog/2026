/* Blunderground, the obstacle run: the courses that are always there, and the numbers the server checks times with. Nothing else in here, because accounts/fps.js reads this file as well.
   id: a number that never gets another meaning, it says which board a time belongs to (runBoard in accounts/fps.js). least: no run can be faster than this, in milliseconds.
   gold, silver, bronze: milliseconds. They come from a robot that runs with every piece, see tests/run.cjs. */
export const RUNS = {
  roofs:{id:0, name:'Rooftops', text:'The easy one. People have died on easy ones.', least:13000, gold:36000, silver:45000, bronze:62000},
  towers:{id:1, name:'Castling', text:'Towers that move the way rooks do: straight, and without looking.', least:17000, gold:46000, silver:58000, bronze:80000},
  books:{id:2, name:'Bookworm', text:'Stacks of books above an ocean of spilled coffee.', least:22000, gold:62000, silver:78000, bronze:108000},
  day:{id:3, name:'Course of the day', text:'A new one every day, the same for everybody. Gone at midnight.', least:11000}
};
export const RUN_MOST = 36e5;   // an hour. After that it is not a run any more
