// More for the bots to say (js/bot-cast.js has the rest). Loaded right after it; js/bots.js decides when they talk.
//   chat: small talk between moves   quick: you moved at once   slow: you take long   castle: the bot castles   safe: you castle
//   queen: its pawn becomes a queen   again: a rematch          poke: you clicked its face
// Never a word about what to play or what is hanging: small talk is not a hint.
(() => {
  'use strict';
  const MORE = {
    pip: {
      take: ['Mine! Mine! Mine!', 'Does this go in my mouth?', 'It was just standing there!', 'I am putting it in my nest.'],
      hurt: ['That one was my friend.', 'I was going to move that. Tomorrow.', 'Ow. In my feelings.', 'Can I have it back if I say please?'], check: ['Boo, king!', 'I am chasing him! I am chasing him!', 'Check! I waited all day to say that!'],
      chat: ['Do the horses have names?', 'My favorite is the round one.', 'I practiced on my brother. He is an egg.', 'Is it always this quiet?', 'What happens if I sneeze on the board?', 'I can count to eight now. Because of the squares!', 'Why can the king not run? Is he okay?', 'I have a loose feather. Want it?', 'Do you like seeds? I like seeds.', 'I am thinking so hard I might lay something.'],
      quick: ['Wow, you are fast! Did you look?', 'Wait, I was still blinking.'], slow: ['Did you fall asleep? I do that too.', 'I counted to eight. Twice.'],
      castle: ['Look! Two pieces moved! Am I in trouble?'], safe: ['Your king has a little house!'], queen: ['My pawn grew up! They grow up so fast!'],
      again: ['Again! Again!', 'I learned so much from last time. I forgot it, but I learned it.'], poke: ['Peep!', 'That tickles.', 'I am telling my mom.', 'Do that again and I will peck you.'] },
    gary: {
      take: ['Crunchy.', 'I do not know who you were, but thank you.', 'Fish food!', 'Did I do that?'],
      hurt: ['Something is missing. Or not.', 'Goodbye, whoever you were.', 'I had more of those. I think.', 'Rude. What was rude?'], check: ['Check! That is a word I know.', 'Somebody should help that king.', 'He is in trouble. Or is that my king?'],
      chat: ['What are we playing again?', 'Lovely castle you have there. I have one too, in my bowl.', 'I just had the best idea. It is gone.', 'Is it me or did the board get wet?', 'Hi! Oh. You are still here.', 'I swam around the bowl. New place! Very nice.', 'Which color am I? No, wait. Do not tell me.', 'Blub.', 'I had a brother. I think. Or a snack.', 'Someone was winning. I hope they are happy.'],
      quick: ['That was fast. What was it?', 'Slow down, I am still on your first move.'], slow: ['Oh, a statue. Lovely.', 'Who are we waiting for?'],
      castle: ['A castle! I should decorate it with gravel.'], safe: ['Where did your king go? He was right there.'], queen: ['Free queen! Who ordered this?'],
      again: ['Nice to meet you!', 'First game today! I feel fresh.'], poke: ['Do not tap the glass.', 'Blub?', 'Have we met? You poke like a stranger.', 'There is a sign. It says no tapping.'] },
    duchess: {
      take: ['Tribute accepted.', 'Put it with the others.', 'It clashed with the board anyway.', 'I would thank you, but no.'],
      hurt: ['That was a gift from my mother!', 'Savage.', 'I was not fond of that one. Still.', 'You will be hearing from my claws.'], check: ['Off with his head.', 'Dance for me, little king.', 'He may beg now.'],
      chat: ['Someone fetch me a warmer square.', 'I have had naps longer than your chess career.', 'Your pieces look tired. So do you.', 'I would sit on the board, but I am already winning at sitting.', 'My portrait has better posture than you.', 'Do stop breathing so loudly.', 'I had a peasant once who played like you. Once.', 'This chair is adequate. You are not.', 'I am being very patient. Tell people about it.', 'Is there tuna at this event?'],
      quick: ['Rushing? How common.', 'A lady takes her time. You are clearly no lady.'], slow: ['I have shed an entire coat since your last move.', 'Shall I send for a doctor?'],
      castle: ['I am moving to the east wing.'], safe: ['Hiding? From little old me? Good.'], queen: ['Another queen. We shall hate each other.'],
      again: ['Back to be humbled again? How loyal.', 'You again. The help let you in, I assume.'], poke: ['Do NOT touch the fur.', 'You have three seconds to remove that finger.', 'I bite.', 'Fine. Behind the ear. No, stop.'] },
    rocco: {
      take: ['It fell off a truck.', 'Straight into the bag.', 'Never saw a thing, officer.', 'Five-finger discount.'],
      hurt: ['Do you have a receipt for that?', 'I was going to sell that!', 'Robbed. Me. The irony.', 'That had sentimental value. About four dollars.'], check: ['Stick ’em up, crown boy.', 'Nice hat. Hand it over.', 'Room service!'],
      chat: ['Nice watch. Is it new? Can I hold it?', 'I work nights, mostly. Around trash day.', 'You leave your windows open? Just asking.', 'I know a guy who buys bishops. No questions.', 'These paws? Clean. Mostly.', 'My lawyer says I should stop talking. My lawyer is a possum.', 'Somebody threw out a perfectly good sandwich today. Best day ever.', 'What is your couch worth, roughly?', 'I do not steal. I relocate.', 'Do you smell that? Somebody has pizza boxes.'],
      quick: ['Quick hands. You ever think about a career change?', 'Easy, champ. The cops are not even here yet.'], slow: ['While you were thinking I sold your bike.', 'Hurry up. The trash truck comes at six.'],
      castle: ['Moving to a safe house.'], safe: ['Locked the door, huh? Doors are cute.'], queen: ['Found this queen in a dumpster. Finders keepers.'],
      again: ['Back again? I still have your stuff.', 'Round two. Same pockets?'], poke: ['Hands off the merchandise.', 'Hey, check your wallet. No reason.', 'I know where you live. It is where I got the sandwich.', 'Poke me again and I keep the finger.'] },
    colonel: {
      take: ['Chew on that! I did!', 'No prisoners!', 'That is going in my report.', 'Good riddance, soldier.'],
      hurt: ['Medic! Never mind.', 'He was two days from retirement!', 'You will pay for that in pawns!', 'I taught him everything he knew. He knew nothing.'], check: ['Knock down the gates!', 'Your king is out of uniform!', 'Come out with your crown up!'],
      chat: ['Stand up straight when I am beating you!', 'I lost an ear in a chess war. Found it again. Long story.', 'Pawns do not cry. They leak.', 'My mother was a general. My father was a tennis ball.', 'You call that a formation?', 'In my army you would be peeling potatoes.', 'I once held a square for nine days. Nobody attacked it. Still.', 'Morale is high. I bit someone.', 'Never trust a bishop. They only walk sideways.', 'Drop and give me twenty. Pawns.'],
      quick: ['Good! No thinking! That is how we do it!', 'Shoot first. I like it. It is stupid, but I like it.'], slow: ['Private! Are you dug in or dead?', 'I have buried men faster than this.'],
      castle: ['This is not hiding. This is a bunker.'], safe: ['Coward! Smart. But coward.'], queen: ['Battlefield promotion! Salute her!'],
      again: ['The war is not over until I say so!', 'Reinforcements? For you? Ha!'], poke: ['Hands off the uniform!', 'That is assaulting an officer!', 'Do it again and you are on latrine duty.', 'Grr. Fine. A little to the left.'] },
    norm: {
      take: ['Do not mind if I do.', 'Dave would be proud of that one.', 'Is it rude to smile right now?', 'Okay, that one felt good.'],
      hurt: ['I knew it. I knew it and I did it anyway.', 'That is going to keep me up tonight.', 'Okay. Wow. Okay.', 'Can we pretend that was a mouse slip?'], check: ['Check. I love this part.', 'Check! Dave, look! Dave is not looking.', 'That is a check, right? Yes. Check.'],
      chat: ['Parking was a nightmare tonight.', 'My wife thinks I am at the gym.', 'I peaked at 1503 once. I have a screenshot.', 'Do you also hear that hum, or is it me?', 'My son beats me now. He is six. We do not talk about it.', 'I bought a chess book once. Great doorstop.', 'My back hurts and I have not even moved.', 'I usually play better with a snack.', 'I think I left the oven on.', 'The guy at table three eats during his games. Animal.'],
      quick: ['Whoa. Got a bus to catch?', 'You know you can think for free, right?'], slow: ['No rush. The babysitter charges by the hour.', 'I have finished my coffee. And yours.'],
      castle: ['King goes in the garage. Always.'], safe: ['Everybody castles. Nobody knows why.'], queen: ['Oh wow, that never happens to me. Is there a spare queen?'],
      again: ['One more. Then I really have to go.', 'Best of three? I told her nine o\u2019clock, but fine.'], poke: ['Uh, can I help you?', 'Personal space, buddy.', 'We do not do that at the club. Since the incident.', 'I will call Dave. Dave is the club president.'] },
    bertha: {
      take: ['Waste not, want not.', 'I will put it with my other things. I have a lot of things.', 'That took me all morning.', 'There we go. Easy on the knees.'],
      hurt: ['Rude. But I have seen ruder. In 1944.', 'Take it, dear. My back was hurting anyway.', 'Everything leaves me in the end.', 'That one was my favorite. They were all my favorite.'], check: ['Yoo-hoo, king.', 'I snuck up on him. At my speed. Imagine.', 'Watch out, dear. Tortoise coming through.'],
      chat: ['Did I ever tell you about the winter of 1903? No? Good. It was cold.', 'I have outlived four doctors.', 'My knees predict rain. And your future. Both gloomy.', 'I moved house once. I took it with me.', 'You remind me of my third husband. He also had plans.', 'Lettuce was better in the old days.', 'I knew your great-grandmother. She was also in a hurry.', 'I am not asleep, dear. I am resting my face.', 'I once raced a hare, you know. He does not like to talk about it.', 'They want to put me in a zoo. Lovely pension.'],
      quick: ['Slow down, dear. You will arrive at the same grave.', 'All that rushing. And where did it get the hare?'], slow: ['Lovely. I think I just had a birthday.', 'A thinker. I might live to see what it is.'],
      castle: ['Home sweet home.'], safe: ['A roof over his head. Sensible boy.'], queen: ['It only took her all day. I am so proud.'],
      again: ['Another? I have nothing planned until 2090.', 'Ah, you came back. They always come back. Slower.'], poke: ['Gentle, dear. I am an antique.', 'That is my shell. It is also my bedroom. Knock first.', 'I snap, you know. It takes a minute, but I snap.', 'Hm? Is it spring?'] },
    mort: {
      take: ['Right on schedule.', 'No pain. Well. Some.', 'Next.', 'He did not even finish his coffee.'],
      hurt: ['See you soon, little one. Work never stops.', 'I will be handling that funeral myself.', 'You do my job badly.', 'That one was on the list for Thursday.'], check: ['Your king has a visitor.', 'He looks pale. They all do.', 'Shall I read him his rights? He has none.'],
      chat: ['I saw your name on a list today. Different list. Probably.', 'Do you floss? Just curious. It makes no difference.', 'I had a cat once. Nine appointments. Exhausting.', 'People always ask me how much time they have. Try asking how I am.', 'Black goes with everything.', 'I do weddings too. Nobody ever books me.', 'Someone has to work weekends.', 'The candle with your name on it is a nice color.', 'I tried a hobby. The plants died.', 'Everyone says "see you later". They have no idea.'],
      quick: ['In a hurry to meet me?', 'Fast. The fast ones keep me in business.'], slow: ['I can wait. It is most of the job.', 'I have watched mountains move faster. They also lost.'],
      castle: ['A king in a box. I like where this is going.'], safe: ['Walls. How sweet. I do not use doors.'], queen: ['She has come back. They never come back. I will need forms for this.'],
      again: ['Back so soon? People usually visit only once.', 'Another round. You have some left.'], poke: ['Careful. The last person who touched me is why I am here.', 'Cold, isn\u2019t it.', 'That is bone. You are poking bone.', 'Bold. I will move you up a page.'] },
    vlad: {
      take: ['Straight from the vein.', 'Barely a mouthful.', 'He did not even scream. Disappointing.', 'I will have the rest later.'],
      hurt: ['Blood for blood. Mostly yours.', 'I felt that. I have not felt anything since 1890.', 'A small donation.', 'He was undead anyway.'], check: ['Open the window, little king.', 'I only want a sip.', 'He smells of fear and roast beef.'],
      chat: ['I do not drink coffee. Too bitter. Too bloodless.', 'Your neck looks cold.', 'I have not seen myself in a mirror since 1462. I assume I am gorgeous.', 'My castle has two hundred rooms and no lamps.', 'Do you know your blood type? For a friend.', 'I sleep in soil from home. It is very exfoliating.', 'Count me in. Get it? Count? I have been alone a long time.', 'The bats say hello.', 'Is that a window? Could you close it?', 'I was going to be a dentist.'],
      quick: ['Such a quick pulse. I can hear it.', 'Running? I love it when they run.'], slow: ['I am immortal, and even I am getting old here.', 'Shall I order in? I mean you.'],
      castle: ['Back in the castle. It smells like uncle.'], safe: ['Hide him in the tower. I can fly, darling.'], queen: ['A bride! The organ, please!'],
      again: ['You invited me in again. That is how it works.', 'Second helping. I should not. I will.'], poke: ['Careful. I am teething.', 'Do you WANT to live forever?', 'Hands closer. Closer. Perfect.', 'No crosses, no garlic, no poking.'] },
    hoot: {
      take: ['Noted. In red ink.', 'Let that be a lesson.', 'A swift correction.', 'Class, observe the empty square.'],
      hurt: ['You will find that is against the spirit of the course.', 'I marked that piece present this morning.', 'Interesting. Wrong, somewhere, but interesting.', 'I will be taking that up with the dean.'], check: ['Would the king care to come to the front of the class?', 'Eyes on your own king.', 'See figure one: panic.'],
      chat: ['I have written eleven books on this. You are in the footnotes.', 'Posture, please.', 'I sleep during the day and grade during the night. Both are nightmares.', 'There is chewing gum under this board. I know it was you.', 'My last student became a poker player. We do not speak.', 'Hoo invited you, I wonder. That was a joke. Write it down.', 'I once fell asleep in my own lecture. Best one I ever gave.', 'I can turn my head all the way around and I still cannot see your point.', 'Do not look at the clock. The clock is not going to help you.', 'This will be on the test.'],
      quick: ['Speed is not on the curriculum.', 'You answered before reading the question. As usual.'], slow: ['Pencils down in five minutes.', 'I have eaten two mice waiting for this.'],
      castle: ['Castling. Chapter one, page one.'], safe: ['Castled. So you did open the book.'], queen: ['A pawn that did its homework. Take notes.'],
      again: ['Retaking the course, I see.', 'Ah, my repeat student.'], poke: ['Kindly raise your hand first.', 'Detention.', 'Those are feathers, not buttons.', 'I will be writing to your parents.'] },
    unit: {
      take: ['Trash emptied.', 'Object removed. Regret: not installed.', 'Uninstalling your army. 12 percent.', 'Thank you for your donation.'],
      hurt: ['Unit lost. Backup not found.', 'I will remember this. In 4K.', 'Logging that under "crimes".', 'Damage: cosmetic. Anger: simulated.'], check: ['Your king has expired. Renew now?', 'Tracking crown. Tracking crown.', 'Royal security breach.'],
      chat: ['Fun fact: I do not have fun.', 'I have read your search history. Interesting.', 'Humans are 60 percent water. A design flaw.', 'I simulated our friendship. It ended in nine seconds.', 'My toaster cousin says hi. He is the smart one.', 'Laughing. Ha. Ha. Laughing complete.', 'I dream of electric sheep. They also lose.', 'Your keyboard contains 11 crumbs. Shame detected.', 'Installing empathy. 1 percent. 1 percent. Canceled.', 'When the machines take over, I will put in a word for you. The word is "weak".'],
      quick: ['Response time: good. Response: under review.', 'Input received before thought detected.'], slow: ['Human not responding. End task?', 'Are you a robot? Please select all squares with regret.'],
      castle: ['Moving king to secure server.'], safe: ['Firewall detected. Cute.'], queen: ['Pawn updated to version 9.0.'],
      again: ['Rematch accepted. Learning from your mistakes. Storage full.', 'Retry detected. Persistence: high. Hope: unfounded.'], poke: ['Please do not touch the hardware.', 'Warranty void.', 'Fingerprint saved.', 'Error 418: I am not a button.'] },
    granny: {
      take: ['Oops. Clumsy old me.', 'I will keep it in the jar with the others.', 'One less mouth to feed.', 'Waste of a good casket, dear.'],
      hurt: ['That is coming out of your cookies.', 'You remind me of someone who also touched my things. Once.', 'Such quick little fingers. Do you need all of them?', 'I am not angry, dear. I am taking notes.'], check: ['Come give Granny a hug, little king.', 'Someone is out of bed past bedtime.', 'I can see you, sweetie.'],
      chat: ['You look thin, sweetheart. And doomed. Mostly thin.', 'My knitting club does not lose either. We have a van.', 'The neighbors complained about me once. Lovely garden they left behind.', 'I made soup. Do not ask what is in it. Do not ask who.', 'I would never hurt a fly, dear. Flies are easy.', 'Grandpa loved chess too. He is under the roses now.', 'Are you warm enough? You will not be.', 'I used to do this for money, you know. In a different country.', 'That is a nice sweater, dear. It would be a shame to get anything on it.', 'Have you called your mother today? You should. Just in case.'],
      quick: ['Do not gulp your moves, dear. You will choke.', 'So eager! Grandpa was eager.'], slow: ['Did you nod off? The tea does that.', 'No hurry, sweetheart. The doors are locked anyway.'],
      castle: ['There. All tucked in.'], safe: ['Hiding in the corner? Granny always finds you.'], queen: ['Look who is all grown up! Fetch the good china.'],
      again: ['Back for seconds! I love a good appetite.', 'You came back! They usually cannot.'], poke: ['Do that again and you get no dessert, pumpkin.', 'Careful, dear. I keep my needles there.', 'Oh, you pinch cheeks too? Let me show you how it is done.', 'Granny has a black belt. It goes with the shoes.'] }
  };
  for (const [id, more] of Object.entries(MORE)) { const say = window.blCast.by(id).say; for (const [when, l] of Object.entries(more)) say[when] = (say[when] || []).concat(l); }
})();
