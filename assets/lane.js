
import * as THREE from "__THREE__";
const Q = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
// ---------- stall conversation engine (inlined by build_chat.py from src/chat-engine.js) ----------
// Bramblewycke stall conversation engine (version one, Dec 11 2026).
// Runs entirely in the page: no network, no API keys. 4 stalls x 2 speakers = 8 voices.
// Everything at the stalls is a SAMPLE preview: no prices, no live checkout, nothing bought, sold or traded.
// A live LLM backend can be plugged in later through window.BRAMBLEWYCKE_CHAT_ENDPOINT (see app-chat.js); this engine stays as the fallback.
const BWChat = (() => {
  const norm = (s) => (" " + String(s || "").toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[^a-z0-9'$ ]+/g, " ").replace(/\s+/g, " ").trim() + " ");
  const STALL_NAMES = { potter: "the Potter's cottage", blacksmith: "the Blacksmith's cottage", weaver: "the Weaver's cottage", storyloom: "Story Loom" };
  const STALL_WHERE = {
    potter: "Cottage 1, the Potter, is the first on the left as you come in from the gate. Clay jug on the board, and a kick wheel round the back.",
    blacksmith: "Cottage 2, the Blacksmith, sits on the right side of the lane. Follow the ring of the hammer and the little glow of the forge.",
    weaver: "Cottage 3, the Weaver, is back on the left, past the smithy, with the blue awning and the bolts of cloth on the counter.",
    storyloom: "Cottage 4, Story Loom, is right at the end of the lane under the burgundy awning. Jeff makes a custom storybook for each family there, and the book keeps going for the whole of a child's growing up. In this preview it's all talk and looking.",
  };
  const STALL_RE = { potter: /\b(potter|pottery|cottage 1)\b/, blacksmith: /\b(blacksmith|smith|smithy|forge|cottage 2)\b/, weaver: /\b(weaver|weaving|cottage 3)\b/, storyloom: /\b(story loom|storyloom|storybooks?|family book|legacy book|cottage 4)\b/ };

  // ---------- village knowledge, voiced two ways: the shopkeeper (k) and the maker or merchant (m) ----------
  const VILLAGE = {
    ethos: { label: "what Bramblewycke is about", re: [/\b(ethos|believe|stand for|values|mission|purpose|meaning|philosophy)\b/, /\bwhat (is|s) (this|bramblewycke|this place|the village)\b/, /\babout (this place|the village|bramblewycke)\b/, /\b(relics?|human experience|old souls?|authentic)\b/, /\bwhy (does|did|is) (this|bramblewycke|the village)\b/],
      k: ["Bramblewycke is a gathering place for artisans and other old souls, where the curious are welcome. What we keep here are authentic handcrafted relics of the human experience: things made slowly, by real hands, that carry a bit of the maker with them.",
          "It's meant to feel like the opposite of the glossy, hurried world outside. Timber, stone, iron and earth. You come down the lane to slow down, meet the people who make things, and remember what work by hand feels like.",
          "The way I see it, craft is the currency here and community is the foundation. Neighbors vouch for each other, tend the commons together, and the work does the talking."],
      m: ["To me it's simple: this is a place where handmade things, and the people who make them, are taken seriously. Authentic handcrafted relics of the human experience, that's how it's put, and I think it's right.",
          "Out there everything's quick and shiny. In here you can still see the thumbprint in the clay or the hammer mark in the iron. Old souls find each other that way.",
          "Craft is our currency and community is our foundation. You earn your place by showing up, helping, and doing honest work, and your neighbors notice."] },
    belong: { label: "visiting vs. living here", re: [/\b(live here|living here|move in|moving in|settle|join|joining|villagers?|residents?|apply|application|applying|belong|membership|member|tiers?)\b/, /\b(my own cottage|cottage of my own|get a cottage|have a cottage|own a cottage)\b/, /\b(visit|visiting|visitors?|guests?|just looking|passing through|stay)\b/],
      k: ["Anyone curious can visit. Walk the lane, look at the work, talk with us. That's what you're doing now, and you're welcome any time.",
          "Living here is a step further. Villagers each hold a cottage, and Artisans are villagers with a craft and a stall of their own. The village starts with ten cottages, and a tenth of them are always kept open for newcomers.",
          "The first ten villagers come in by application. After that, each new villager is vouched for by two people who already live here. The invitation goes out on a Friday, there's a welcome on the green on Saturday, and the new name goes into the village ledger.",
          "And a cottage can grow with you: a workshop annex once your work has been vouched for, a second room once you've hosted a gathering. You earn it by really being here, not by clicking."],
      m: ["Visiting is easy: wander in, look, ask questions, like you're doing. Living here means holding a cottage of your own, and for makers like me, keeping a stall at the front with the workshop behind it, the way old village crafts were laid out.",
          "There are three standings: Visitors, Villagers, and Artisans. An Artisan is a villager first, with a craft on top. New folk after the first ten are vouched for by two residents, welcomed on the green on a Saturday, and written into the ledger.",
          "Your cottage grows with you, too. A workshop annex once your work's been vouched for, a second room once you've hosted a gathering. It rewards really being present, which I like."] },
    sale: { label: "buying and prices", re: [/\b(price|prices|cost|costs|how much|buy|buying|purchase|for sale|sell|selling|sold|checkout|pay|paying|money|order|ordering|ship|shipping|afford|cheap|expensive|dollars?|cash|card|commission)\b/, /\$/],
      k: ["Nothing's for sale in this first version, I'm afraid. No prices and no checkout. It's a sample preview for looking, visiting, and meeting the work.",
          "When the marketplace does come, the idea is that it presents authentic handcrafted relics of the human experience, sold by the people who made them. Until then, my job is to show the work and tell its story.",
          "If something here speaks to you, remember it. When real villagers open their stalls, you'll know where to find work like it."],
      m: ["Not yet. This is a sample preview, so there are no prices and no checkout, and nothing changes hands. I'm here to show the work and talk about how it's made.",
          "When the village opens a market, it'll be maker to buyer, with the story of each piece attached. For now, think of my board as a window, not a shop counter.",
          "If you've a piece in mind, keep the thought. A real stall will open in its time."] },
    sample: { label: "what's real in this preview", re: [/\b(sample|samples|fake|placeholder|preview|prototype|demo|test|testing|beta|version one|v1|ai made|generated|real person|real villager)\b/, /\bis (this|it|any of this) real\b/, /\b(are you (real|a bot|a robot|ai|an ai|human|a person)|robot|chatbot)\b/],
      k: ["Honest answer: this is a sample preview. I'm a sample shopkeeper, the artisan beside me is a sample avatar, and the pieces on the board are sample pictures. No real villager has moved in yet.",
          "It's a test of how a stall will look and feel, so the first real artisans can see their place before they arrive. When they come, their own work and their own faces replace ours.",
          "You're one of the first people walking this lane, which makes you part of building it. Tell whoever sent you what you'd want to see here."],
      m: ["I'm a sample avatar, standing in until a real villager takes this cottage. The work on the board is sample pictures too, made to show how a stall will look.",
          "So treat what I tell you as the spirit of the craft, not a real person's life story. When a real artisan arrives, they'll tell you their own.",
          "You're early, which I think is rather wonderful. The lane's being built as people walk it."] },
    village: { label: "the lane and the village", re: [/\b(village|lane|gate|green|ledger|cottages|how many|the sign|square|streets?|map|around here|this place)\b/, /\bwhere am i\b/],
      k: ["You came in through the gate. The sign there reads 'Welcome to Bramblewycke, a gathering place for artisans and other old souls, where the curious are welcome.' Four cottages are open along the lane right now: the Potter, the Blacksmith, the Weaver, and Story Loom at the end.",
          "The plan is ten cottages to start, with makers living right where they work, workshop at the front, living space behind, just as old village crafts were laid out.",
          "There's a green for gatherings and welcomes, and a ledger where every villager's name is written. Small things, but they make it a place rather than a website."],
      m: ["This lane's the heart of it: four cottages open now, each with its stall at the front. Gate behind you, Story Loom at the far end.",
          "Makers share the same lanes as everyone else, workshop at the front, home behind. You'll find the green past the cottages; that's where newcomers are welcomed.",
          "Ten cottages to begin, and room to grow along the same lanes as more makers arrive."] },
    currency: { label: "craft as currency", re: [/\b(currency|points|xp|experience points|earn|earning|rewards?|barter|bartering|exchange|gifts?|gifting|economy)\b/],
      k: ["Craft is the currency here. There are two kinds of points: villager points for showing up, helping and tending the commons, and artisan points for posting work, teaching, and completing trades. Same currency, different doors.",
          "Points open things up, like a workshop annex or a second room. But they're tied to really being here; automated busywork doesn't count.",
          "Old villages mixed coin, goods and neighborly credit. We're aiming for that same spirit: what you give to the place comes back to you."],
      m: ["Craft as currency means your work and your help are what count. Villager points for helping and showing up, artisan points for posting work, teaching and trading.",
          "Teaching counts as much as making, which I'm glad of. Someone showed every one of us how.",
          "It's not about piling up points. It's that good work and good neighboring should open doors."] },
    community: { label: "community here", re: [/\b(community|together|neighbors?|neighbours?|commons|gather|gathering|gatherings|friends?|lonely|people here|purpose)\b/],
      k: ["Community is the foundation. Neighbors vouch for each other, keep an eye on the commons, and turn out for gatherings on the green.",
          "Think of the old harvest days and church ales: music, games, everyone out together. We'd like gatherings like that here, hosted by the villagers themselves.",
          "A lot of people are hungry for purpose and good company right now. A village of makers is a fine place to find both."],
      m: ["Making things is lonely work if you let it be. Here you've neighbors at the next stall, someone to borrow a tool from, someone to show your latest piece to.",
          "Host a gathering and your cottage earns a second room. That tells you what this place values.",
          "It's a place to belong, not just a place to show your wares."] },
    modern: { label: "modern makers", re: [/\b(3d|three d|laser|lasers|printer|printers|printing|modern|technology|tech|computer|cnc|digital|engrav(e|er|ers|ing))\b/],
      k: ["Modern makers are welcome too: laser engravers, 3D printers, metal engravers. Their cottages keep the same timber-and-stone look outside, and the tools and finished pieces are shown inside.",
          "What matters is that real hands and real care are behind the work. The village's look is shared; who belongs isn't limited by it.",
          "There's going to be a craft directory, too, so a visitor can look up candles, leatherwork, rugs, laser engravings, whatever they're after."],
      m: ["Oh, we'd welcome them. A laser engraver or a 3D printer can make beautiful things if the maker cares. The cottages all look handmade outside; inside, every maker uses their own tools.",
          "Craft isn't about which tool you hold. It's whether a person stood over the work and cared how it turned out.",
          "The craft list grows as new makers arrive, so there's room for crafts we haven't even named yet."] },
    smalltalk: { label: "the evening on the lane", re: [/\b(weather|cold|warm|rain|raining|snow|snowing|winter|christmas|holiday|holidays|evening|sunset|tonight|lovely|beautiful|pretty)\b/],
      k: ["It's always a gentle evening on this lane, lanterns lit, sun low over the hedgerows. Good light for looking at handmade things.",
          "Winter outside, maybe, but it's warm by the lanterns. Stay as long as you like.",
          "I never tire of this light. It makes the whole lane look like a story."],
      m: ["Lovely light this evening, isn't it? Low sun is the best for showing off texture.",
          "Warm by the lantern. The best evenings are the ones spent near something handmade.",
          "I could stand here all night. Some days I do."] },
  };

  // ---------- the four stalls ----------
  const S = {};
  S.potter = {
    pieces: [
      { k: "jug", label: "the hand-thrown clay jug", re: /\b(jug|jugs|pitcher|clay jug|pot)\b/ },
      { k: "basket", label: "the woven willow basket", re: /\b(basket|baskets|willow|wicker|woven)\b/ },
      { k: "spoons", label: "the carved wooden spoons", re: /\b(spoons?|carved|carving|wooden|wood)\b/ },
    ],
    keeper: {
      opener: "Evening, and welcome to the Potter's stall. I keep it while the potter's busy at the wheel, and today she's here beside me. Ask me anything, or turn to her if you want the clay talk straight from the source.",
      about: ["I'm the shopkeeper. Every villager gets one: I mind the stall when the artisan's away, so the cottage is never shut to the curious. When she comes by, like today, we stand here together.",
              "I can tell you about the pieces, the village, and how things work here. For the deep craft questions, the potter beside me knows best.",
              "I'm a sample shopkeeper in this preview, standing in until a real villager's own keeper takes the post."],
      partner: { label: "the potter", re: /\b(potter|her|she|artisan|maker|who made)\b/, lines: [
              "That's the potter, a sample avatar for now, clay on her apron and all. She throws on a kick wheel round the back of the cottage and fires in a small kiln behind the garden wall.",
              "She's patient in a way I'll never be. A jug like the one on the board goes from lump of clay to finished piece over a couple of weeks, with drying and two firings.",
              "Ask her about her glazes. She'll talk your ear off, happily."] },
      jug: ["The clay jug is the potter's own sort of piece: thrown on the wheel, handle pulled by hand, and left a little imperfect on purpose. A sample picture for now.", "People like to run a thumb along the rim. You can feel where her fingers held it. That's the 'relic of the human experience' part."],
      basket: ["The willow basket's a sample from the village's wider craft, set on our board to show how a stall can hold neighbors' work too. Willow woven green, then left to dry tight.", "In a real village, a potter's board often carried a friend's basket or two. We liked that idea."],
      spoons: ["The carved spoons are another stand-in from the village, green wood carved with a knife and finished with oil. Sample pieces, like the rest.", "They sit by the jug because that's how a kitchen really looks: clay, wood and willow together."],
      chips: [["Who's the potter?", "Who is the potter beside you?", "partner"], ["Tell me about the jug", "Tell me about the clay jug", "jug"], ["Can I live here?", "Can I live here or just visit?", "belong"], ["Who are you?", "Who are you?", "about"], ["What is Bramblewycke?", "What is Bramblewycke about?", "ethos"], ["Is anything for sale?", "Is anything for sale?", "sale"]],
    },
    artisan: {
      opener: "Hello there. Mind the clay dust. I'm the potter, well, a sample one, until a real villager takes this cottage. Ask me about the jug, the wheel, the kiln, anything at all.",
      about: ["I'm the potter. I work at a kick wheel at the back of the cottage, and I fire in a little kiln behind the garden wall. The shopkeeper minds the front when my hands are muddy, which is most days.",
              "I came to clay because it's honest. It remembers everything you do to it, good and bad.",
              "In this preview I'm a sample avatar. A real potter will bring her own story when she moves in."],
      partner: { label: "the shopkeeper", re: /\b(shopkeeper|keeper|she minds|minds the stall|when you're away|while you're away)\b/, lines: [
              "The shopkeeper keeps my stall open when I'm at the wheel or the kiln. Every villager has one, so the door's never shut to visitors.",
              "She knows the village better than I do. I mostly know clay."] },
      jug: ["The jug starts as about three pounds of stoneware clay, wedged to get the air out, then centered and thrown on the wheel. I pull the handle separately and join it while both are leather-hard.",
            "It's bisque fired first, then glazed and fired again, hotter. That little drip near the foot? I left it. Perfect pieces don't tell you anything about the hands that made them.",
            "A jug like that is meant to be used: water on the table, milk at breakfast, flowers in summer. Pottery that sits on a shelf is only half alive."],
      basket: ["The basket's not mine. It's a sample of willow work, set on my board because I love how clay and willow look together. Willow's cut in winter, soaked, and woven while it bends.", "If a basket maker joins the village, I'll gladly give them the space on my board."],
      spoons: ["The spoons are green-wood carving, another neighbor's sort of craft, standing in as a sample. Cut fresh, carved with a hook knife, dried slowly, oiled.", "I use one just like them for mixing glaze, oddly enough."],
      topics: {
        clay: { label: "the clay", re: [/\b(clay|stoneware|earthenware|porcelain|mud|dig|wedg(e|ing))\b/], lines: ["I use stoneware mostly. It's tough, fires hot, and takes a glaze beautifully. Some potters dig their own from a creek bank; I'd like to try that here someday.", "Before throwing, you wedge it, kneading like bread, to push the air out. An air bubble in the wall can crack a pot in the kiln.", "Clay has a memory. Twist it carelessly early on and it'll warp in the firing to remind you."] },
        wheel: { label: "throwing on the wheel", re: [/\b(wheel|throw|throwing|thrown|center|centering|spin|kick wheel)\b/], lines: ["I throw on a kick wheel, foot-powered, so the speed comes from me. You center the clay first, which is the hardest part to learn and the part you never stop learning.", "Then you open it, pull the walls up in three or four passes, and shape. A jug might take ten minutes on the wheel and two weeks in total.", "If you ever sit at a wheel, keep your elbows braced on your knees. That's the whole secret, nearly."] },
        kiln: { label: "firing in the kiln", re: [/\b(kiln|fire|firing|fired|bake|bisque|heat|hot|temperature|cone)\b/], lines: ["Two firings. First the bisque, low, to harden the pot so it can take glaze. Then the glaze firing, much hotter, where the glaze melts to glass.", "Opening the kiln is the best moment of the month and sometimes the worst. Fire has the final say, and you learn to accept it.", "A small wood or gas kiln behind the garden wall would suit a village like this. The smell of it carries down the lane."] },
        glaze: { label: "glazes and colors", re: [/\b(glaze|glazes|glazing|color|colour|colors|colours|finish|ash|salt|drip)\b/], lines: ["My glazes are mostly earth tones: iron browns, ash greens, a cream that breaks warm at the edges. I mix them from powders by weight, like baking.", "The drips and pools you see are where the glaze ran thick in the heat. I love that. It shows the fire was part of the making.", "Ash glaze is my favorite: wood ash from the hearth, sieved and mixed in. The fire leaves a bit of itself on the pot."] },
        learn: { label: "learning the craft", re: [/\b(learn|learning|teach|teaching|lessons?|class|classes|beginner|start|how long|apprentice|hard)\b/], lines: ["It takes a few months to center clay reliably and years to throw well. Anyone can start, though. Your first bowl will be lopsided, and you'll love it anyway.", "Teaching earns artisan points here, so I'd be glad to show anyone who stops by. That's how crafts survive: one person showing another.", "Start with bowls. They forgive you. Jugs come later, and handles later still."] },
      },
      chips: [["How was the jug made?", "How did you make the clay jug?", "jug"], ["How does the kiln work?", "How does firing in the kiln work?", "kiln"], ["What about the glazes?", "Tell me about your glazes", "glaze"], ["Could I learn this?", "Could I learn to throw pots?", "learn"], ["What is Bramblewycke?", "What is Bramblewycke about to you?", "ethos"], ["The basket and spoons?", "Who made the basket and spoons?", "basket"]],
    },
  };
  S.blacksmith = {
    pieces: [
      { k: "hook", label: "the hand-forged hearth hook", re: /\b(hook|hooks|hearth hook|pot hook|s hook)\b/ },
      { k: "candlestick", label: "the wrought-iron candlestick", re: /\b(candle|candles|candlestick|candlesticks|holder)\b/ },
      { k: "hinge", label: "the hammered iron hinge", re: /\b(hinge|hinges|door|strap)\b/ },
    ],
    keeper: {
      opener: "Welcome to the Blacksmith's stall. Mind the anvil, it doesn't move for anyone. I keep the stall; the smith beside me keeps the fire. Ask either of us anything.",
      about: ["I'm the shopkeeper here. The smith's at the forge most hours, so I keep the front open and the visitors company. When he steps out, like now, we stand here together.",
              "I know the pieces and the village. If you want to know why iron goes orange before it goes yellow, ask him.",
              "I'm a sample shopkeeper in this preview, holding the post until a real smith's own keeper takes over."],
      partner: { label: "the blacksmith", re: /\b(blacksmith|smith|him|he|artisan|maker|who made)\b/, lines: [
              "That's the blacksmith, a sample avatar for now. Soot on his arms, leather apron, tongs never far from his hand. He works a coal forge at the back of the cottage.",
              "He's quieter than you'd think, until you ask about iron. Then you'd best pull up a stool.",
              "He likes making things that get used every day and outlast their owners: hooks, hinges, latches, fire tools."] },
      hook: ["The hearth hook's for hanging a pot or kettle by the fire, one bar of iron drawn out, curled and twisted. A sample picture for now.", "Hang one by a hearth and it'll still be there when your grandchildren are grown."],
      candlestick: ["The candlestick's a favorite with visitors. Scrolled feet, a twisted stem, a little drip pan. Sample work, made to show what the forge can do.", "Iron and candlelight suit each other. Hard metal, soft light."],
      hinge: ["The strap hinge is plain, honest work: hammered flat, the end curled into a leaf, holes punched hot. A sample, like the others.", "Old village doors hung on hinges like that for two hundred years. Iron doesn't hurry."],
      chips: [["Who's the blacksmith?", "Who is the blacksmith beside you?", "partner"], ["Tell me about the hook", "Tell me about the hearth hook", "hook"], ["Can I live here?", "Can I live here or just visit?", "belong"], ["Who are you?", "Who are you?", "about"], ["Is anything for sale?", "Is anything for sale?", "sale"], ["What is Bramblewycke?", "What is Bramblewycke about?", "ethos"]],
    },
    artisan: {
      opener: "Evening. Don't mind the soot, it washes off, mostly. I'm the smith here, a sample one until a real villager takes up this forge. Ask me about the iron, the fire, or the pieces on the board.",
      about: ["I'm the blacksmith. Coal forge at the back, anvil out front where folk can watch. I make hearth tools, hooks, hinges, latches, the iron that holds a home together.",
              "I like work that gets used every single day. Nobody thanks a hinge, but every door needs one.",
              "In this preview I'm a sample avatar. A real smith will bring his own hammer marks and his own stories."],
      partner: { label: "the shopkeeper", re: /\b(shopkeeper|keeper|minds the stall|when you're away|while you're away)\b/, lines: [
              "The shopkeeper keeps the front while I'm at the fire. I'd be no good at it; I'd talk iron at everyone till they fled.",
              "Every villager gets one. Means my stall's open even on days I'm at the green or asleep."] },
      hook: ["The hearth hook starts as one square bar of mild steel. Heat it, draw the end to a point, scroll it back on itself, then put a twist in the middle while it's bright orange.",
             "The twist isn't just pretty. It stiffens the bar and catches the light by the fire. Old smiths knew decoration and strength can be the same thing.",
             "Finished with beeswax rubbed on warm, so it darkens and won't rust by the hearth."],
      candlestick: ["Candlestick's three parts: the scrolled feet, the twisted stem, and the cup and drip pan on top. Each foot scrolled over the horn of the anvil, then all three riveted together hot.",
                    "Riveting hot is satisfying work. The rivet shrinks as it cools and pulls everything tight, no glue, no bolts.",
                    "A candle in an iron holder looks a hundred years old the day you light it. That's the idea."],
      hinge: ["The strap hinge is hammered flat from a thicker bar, the end split and curled into a leaf, the nail holes punched while it's hot so the iron doesn't crack.",
              "You can see every hammer blow on the face of it. I leave them. A ground-smooth hinge looks like it came from a factory.",
              "Hinges are my test piece. If a smith can make a hinge that hangs true and swings quiet, they can make most things."],
      topics: {
        forge: { label: "the forge and fire", re: [/\b(forge|fire|coal|charcoal|coke|heat|hot|bellows|blower|glow|flame)\b/], lines: ["I work a coal forge with a hand-cranked blower. Coal burns hot and clean once it's cooked down to coke in the middle of the fire.", "You read the heat by color: dull red, cherry, orange, yellow. Bright orange to yellow is where iron moves easy under the hammer.", "Go too hot, into sparkling white, and you burn the iron. Every young smith does it once and never again."] },
        anvil: { label: "anvil, hammer and tongs", re: [/\b(anvil|hammer|hammers|tongs|tools?|vise|horn|hardy)\b/], lines: ["Anvil's the heart of the shop. The face for flattening, the horn for curves and scrolls, the hardy hole for cutting and bending tools.", "My main hammer's about two and a half pounds. It's not about hitting hard; it's about hitting in the right place, over and over.", "Tongs I make myself, mostly. First thing a smith learns is to make the tools that hold the work."] },
        iron: { label: "iron and steel", re: [/\b(iron|steel|metal|wrought|mild steel|rust|wax|beeswax|finish)\b/], lines: ["Most of what I make is mild steel these days. True wrought iron's rare now, though I treasure any old pieces I find; it has a grain, almost like wood.", "For a finish, beeswax rubbed on while the piece is still warm. It darkens the iron and keeps rust off indoors.", "Iron's forgiving. Heat it again and you can fix almost anything, except carelessness."] },
        learn: { label: "learning to smith", re: [/\b(learn|learning|teach|teaching|lessons?|class|classes|beginner|start|how long|apprentice|safe|safety|dangerous|burn)\b/], lines: ["Start with a hook. Point, scroll, twist: three skills in one small piece. Most folk can make a decent one their first day with someone beside them.", "Safety first: glasses, leather apron, cotton clothes, and never grab anything at the anvil you haven't watched cool. Hot iron looks just like cold iron.", "I'd teach anyone who stops by. Teaching earns artisan points here, but honestly I'd do it anyway."] },
      },
      chips: [["How's a hook forged?", "How do you forge the hearth hook?", "hook"], ["How hot is the forge?", "How hot does the forge get?", "forge"], ["The candlestick?", "How did you make the candlestick?", "candlestick"], ["Could I learn this?", "Could I learn blacksmithing?", "learn"], ["Tools of the trade?", "What tools do you use?", "anvil"], ["What is Bramblewycke?", "What is Bramblewycke about to you?", "ethos"]],
    },
  };
  S.weaver = {
    pieces: [
      { k: "runner", label: "the handwoven wool runner", re: /\b(runner|runners|table runner|wool runner|rug)\b/ },
      { k: "shawl", label: "the plant-dyed linen shawl", re: /\b(shawl|shawls|wrap|scarf)\b/ },
      { k: "tapestry", label: "the loom-woven tapestry", re: /\b(tapestry|tapestries|wall hanging|hanging|picture)\b/ },
    ],
    keeper: {
      opener: "Welcome to the Weaver's stall. Careful of the bolts of cloth, they've a way of sliding off the counter. I keep the stall; the weaver beside me keeps the loom busy. Ask away.",
      about: ["I'm the shopkeeper here. The weaver's at the loom most hours, and a loom doesn't like being left mid-row, so I mind the front.",
              "I can tell you about the pieces and the village. If you want to know about warp and weft, she's your woman.",
              "I'm a sample shopkeeper in this preview, holding the post until a real weaver's own keeper takes over."],
      partner: { label: "the weaver", re: /\b(weaver|her|she|artisan|maker|who made)\b/, lines: [
              "That's the weaver, a sample avatar for now. Forest-green dress, a shuttle at her belt, dyed thread spools never far away. She's got a floor loom in the back room and a small frame loom by the window.",
              "She dyes her own threads from the garden and the hedgerow. Madder roots for reds, weld for yellows, walnut hulls for browns.",
              "She says weaving is mostly patience and counting. I've watched her; it looks a lot like magic to me."] },
      runner: ["The wool runner's a sample: a long table runner in plain weave with stripes in natural dyes. Made for a farmhouse table.", "It's the kind of piece that gets better with years of breakfasts on it."],
      shawl: ["The linen shawl's dyed with plants from the hedgerow, a soft yellow from weld, I believe. A sample, like the others.", "Linen starts as flax in a field. Hard to believe something so soft starts out as a stiff stalk."],
      tapestry: ["The little tapestry's a sample of picture weaving, the slowest work in the cottage. A hand's width can take a whole day.", "Visitors stand in front of that one longest. It's the one that tells a story."],
      chips: [["Who's the weaver?", "Who is the weaver beside you?", "partner"], ["Tell me about the shawl", "Tell me about the linen shawl", "shawl"], ["Can I live here?", "Can I live here or just visit?", "belong"], ["Who are you?", "Who are you?", "about"], ["Is anything for sale?", "Is anything for sale?", "sale"], ["What is Bramblewycke?", "What is Bramblewycke about?", "ethos"]],
    },
    artisan: {
      opener: "Oh, hello. Let me tuck this shuttle away. I'm the weaver here, a sample one until a real villager takes up this loom. Ask me about the cloth, the dyes, the loom, whatever you're curious about.",
      about: ["I'm the weaver. Floor loom in the back, a frame loom by the window for small tapestries, and a dye pot in the garden most summer days.",
              "I love that every cloth is just two sets of threads crossing, over and under, thousands of times, and somehow it becomes something warm.",
              "In this preview I'm a sample avatar. A real weaver will bring her own patterns and her own stories."],
      partner: { label: "the shopkeeper", re: /\b(shopkeeper|keeper|minds the stall|when you're away|while you're away)\b/, lines: [
              "The shopkeeper keeps the front when I'm mid-row. You can't leave a loom halfway through a pattern without losing your count.",
              "She's lovely with visitors. Better than me; I start explaining twill and people's eyes glaze over."] },
      runner: ["The runner's woven in wool, plain weave, with stripes in madder red and walnut brown. About two meters long on a warp of strong wool.",
               "Plain weave is just over-one, under-one, but the evenness is everything. You beat every row the same so the stripes come out square.",
               "Wool forgives spills and wears in beautifully. Lay it on an oak table and leave it there for thirty years."],
      shawl: ["The shawl's linen, dyed with weld, a plant that grows tall along the hedgerow and gives the clearest yellow there is.",
              "Linen comes from flax: grown, retted, broken, scutched, combed, spun. Weaving's the easy part by the time you get there.",
              "Linen softens every time it's washed and worn. A linen shawl is better in year ten than on day one."],
      tapestry: ["The tapestry is weft-faced picture weaving on the frame loom. Every color is a separate little bobbin, worked back and forth only where it belongs in the picture.",
                 "That's why it's slow, a hand's width a day sometimes. But it's the piece where you can really tell a story in thread.",
                 "Old tapestries kept castle halls warm and told their histories. Mine are smaller, but the idea's the same."],
      topics: {
        loom: { label: "the loom", re: [/\b(loom|looms|shuttle|heddle|heddles|treadle|treadles|shed|beater|reed)\b/], lines: ["My floor loom has four shafts and treadles under it. Press a treadle and a set of warp threads lifts, the shuttle goes through, and you beat the row in.", "Warping the loom takes longer than people expect, a whole day sometimes, measuring and threading hundreds of ends one at a time.", "The rhythm of it is the best part: treadle, throw, beat. After an hour you stop thinking and the cloth just grows."] },
        fiber: { label: "wool, linen and fiber", re: [/\b(wool|linen|flax|fiber|fibre|thread|threads|yarn|spin|spinning|sheep|cotton)\b/], lines: ["Wool and linen are my two loves. Wool from sheep, warm and springy; linen from flax, cool and strong.", "I like to know where my wool comes from. A local flock's fleece, washed and spun, makes cloth that feels like the place.", "Spinning's its own craft. I can do it, but I'm always grateful when a spinner joins the village."] },
        dye: { label: "plant dyes", re: [/\b(dye|dyes|dyed|dyeing|colou?rs?|madder|weld|woad|indigo|walnut|plants?|garden|hedgerow|natural)\b/], lines: ["All my colors come from plants: madder root for reds, weld for yellows, woad for blues, walnut hulls for browns.", "You simmer the fibre with a mordant, usually alum, so the dye holds, then into the dye pot. Each batch comes out a little different, and I like that.", "Overdye yellow with blue and you get greens. Half the garden ends up in my cloth one way or another."] },
        learn: { label: "learning to weave", re: [/\b(learn|learning|teach|teaching|lessons?|class|classes|beginner|start|how long|apprentice|hard)\b/], lines: ["Start on a little frame loom with chunky wool. You'll weave a small square in an afternoon and understand the whole idea.", "The floor loom comes later, once you know how threads behave. It's counting and patience more than anything.", "I'd gladly teach. Teaching earns artisan points here, but mostly I just want more weavers in the world."] },
      },
      chips: [["How's the shawl dyed?", "How did you dye the linen shawl?", "shawl"], ["How does the loom work?", "How does your loom work?", "loom"], ["Which plants make dyes?", "Which plants make your dyes?", "dye"], ["The tapestry?", "Tell me about the tapestry", "tapestry"], ["Could I learn this?", "Could I learn to weave?", "learn"], ["What is Bramblewycke?", "What is Bramblewycke about to you?", "ethos"]],
    },
  };
  S.storyloom = {
    pieces: [
      { k: "years", label: "The Adventures of Ollie and Andy", re: /\b(ollie|andy|cone brothers|mowing adventure|adventures of ollie|years between|all the years|illustrated adventure)\b/ },
      { k: "arrival", label: "The Year You Arrived", re: /\b(year you arrived|first year|arrived|newborn|baby|birth|cradle)\b/ },
      { k: "table", label: "Grandmother's Table", re: /\b(grandmother'?s table|grandmothers table|sunday supper|blue bowl|supper table)\b/ },
    ],
    keeper: {
      opener: "Welcome to Story Loom. Mind the shelf. Those books are the kind a family keeps for a whole childhood. I mind the stall. Jeff beside me makes a custom storybook for each family, and he keeps writing in it as the child grows. In this preview we look and talk. Nothing is ordered yet.",
      about: ["I'm the shopkeeper. I mind the stall when Jeff is at the table with a family's notes, which is most days. When he steps out front, like today, we stand here together.",
              "I can tell you about the cottage and the village. For how a family's book is actually made, Jeff's the one to ask. He'll talk about a first year as gladly as the year a child learned to ride.",
              "I'm a sample shopkeeper in this preview, holding the stool at Story Loom. Jeff is the founding villager. I'm standing in until his own keeper takes the post."],
      partner: { label: "Jeff", re: /\b(jeff|him|he|who writes|who makes the books|the writer)\b/, lines: [
              "That's Jeff, the founding villager. Story Loom is his cottage. He makes one storybook for each family, and the book stays open for the whole of a child's growing up.",
              "He lives here, workshop at the front and home behind, the way the village is laid out. The books on the board are samples, so you can see the kind of pages.",
              "What he likes is the long part. A page when the baby comes. Another when a grandparent tells a story that would otherwise be forgotten. Another years on, when the child can read it back."] },
      arrival: ["The Year You Arrived is a sample of how a Story Loom book often opens. The day a child comes, who was in the room, what the house sounded like.",
                "Jeff says those first pages should sound like the family, not like a card from a shop. Ordinary words, kept carefully."],
      table: ["Grandmother's Table is a sample of a middle page, a story the family already tells out loud. Sunday supper, the chipped blue bowl, the chair at the end.",
              "Those are the pages that keep a person at the table after they're gone. I think those are the ones Jeff likes best."],
      years: ["The Adventures of Ollie and Andy is a sample of an illustrated family adventure on this shelf. Book 1 is The Cone Brothers Mowing Adventure: two brothers, one red mower, one green mower, and the small lessons of working side by side.",
              "The picture on the board is a sample page, the kind of illustration Story Loom Legacy makes so a family can see the shape of a book."],
      topics: {
        loom: { label: "Story Loom", re: [/\b(story loom|storyloom|legacy|this cottage|your cottage|the name|what is this stall|what do you call)\b/], lines: [
              "Story Loom is this cottage, at the end of the lane. Jeff makes a custom storybook for each family here, and the book keeps going while the child grows up.",
              "Some folks call that a legacy storybook. All it means is the book stays in the family, and it tells their story from the early days until the child is grown.",
              "The books on the board are samples of that kind of page. Nothing is ordered in this first version."] },
        childhood: { label: "a book across a childhood", re: [/\b(childhood|whole childhood|entire childhood|grows up|growing up|year after year|they'?re grown|until they are grown)\b/], lines: [
              "A family starts the book when the child is small, sometimes before the child is born, and Jeff keeps a place in it for the years after.",
              "It isn't a book you finish in a month. You come back to it. Birthdays, a first day of school, a summer away, a hard winter when everybody rallied.",
              "Nothing is ordered in this preview. You can still ask Jeff how a family would begin."] },
        sample: { label: "what's real in this preview", re: [/\b(sample|samples|fake|placeholder|preview|prototype|demo|test|testing|beta|version one|v1|ai made|generated|real person|real villager)\b/, /\bis (this|it|any of this) real\b/, /\b(are you (real|a bot|a robot|ai|an ai|human|a person)|robot|chatbot)\b/], lines: [
              "Honest answer. I'm a sample shopkeeper, holding the stool here. Jeff beside me is real. He's the founding villager, and Story Loom is his cottage.",
              "The books on the board are sample pictures, so you can see the kind of work. They aren't a real family's private pages.",
              "Nothing is for sale in this first version. You can look, and you can talk with him about how a family book works."] },
      },
      chips: [["Who is Jeff?", "Who is Jeff beside you?", "partner"], ["What is Story Loom?", "What is Story Loom?", "loom"], ["How does a family book work?", "How does the book work across a childhood?", "childhood"], ["The first year?", "Tell me about The Year You Arrived", "arrival"], ["Who are you?", "Who are you?", "about"], ["What is Bramblewycke?", "What is Bramblewycke about?", "ethos"]],
    },
    artisan: {
      opener: "Evening. I'm Jeff. This cottage is Story Loom, and I'm the founding villager here. I make a custom storybook for a family, one book, and we keep writing it for the whole of a child's growing up. Nothing is for sale in this first version, so today we just talk. Ask me anything.",
      about: ["I'm Jeff. I live at the end of the lane, and Story Loom is the work I do here. A storybook for one family, kept going until the child is grown and can read it back.",
              "Each family gets their own book. I don't write the same one twice. I want the names, the kitchen, the jokes only they laugh at.",
              "The three books on the board are samples, so you can see the shape of it. A real book would carry that family's own days."],
      partner: { label: "the shopkeeper", re: /\b(shopkeeper|keeper|minds the stall|when you're away|while you're away)\b/, lines: [
              "The shopkeeper keeps the front when I'm at the table with a family's notes spread out. Every villager has one, so the door stays open.",
              "She's good with people who aren't sure their ordinary days are worth a book. I think they are. Most of the best pages are ordinary."] },
      arrival: ["The Year You Arrived is how a lot of books open. Who held the child first. What the house sounded like that week. The meal somebody brought over. I write it the way the family tells it.",
                "On the board it's a sample, so you can see the kind of page. A real one has that family's names in it, and their own handwriting in the margin if they want it there.",
                "I leave room to come back. A first year isn't finished when the year is. Somebody always remembers a detail later, and we add it."],
      table: ["Grandmother's Table is a sample of a story the family already has. The Sunday meal. The bowl that got chipped years back. The chair that was always hers.",
              "I ask for the small things. What she cooked when somebody was sad. What she said when a child came in muddy. A short true line beats a long speech.",
              "When a person is gone, that page is how the child still sits with them. A lot of families start a book for exactly that."],
      years: ["The Adventures of Ollie and Andy is an illustrated story I keep on the shelf so families can see another kind of book. Book 1, The Cone Brothers Mowing Adventure, is two brothers learning to work side by side.",
              "Beside it are the heirloom chapters: The Year You Arrived, and Grandmother's Table. Those are the pages a family writes from their own kitchen.",
              "The picture on the board is a sample. A real Story Loom book gets its words from the family, and it gets thicker in their own time. I don't hurry them."],
      topics: {
        loom: { label: "Story Loom", re: [/\b(story loom|storyloom|this cottage|your cottage|the name|what is this stall|what do you call|legacy)\b/], lines: [
              "Story Loom is the name of the work, and of this cottage. One family, one book, and we keep at it for the whole childhood.",
              "Some folks call it a legacy storybook. All that means is the book stays with the family, and it tells their story from the child's early days until they're grown.",
              "I liked the word loom. The weaver up the lane will know why. You don't finish a cloth in an afternoon, and you don't finish a family's story in one either."] },
        begin: { label: "how a family starts", re: [/\b(start a book|start a storybook|start one|start our|family start|begin a|beginning|how do (i|we|you) (start|begin)|how does a family|my family|my child|my children|our child|our children|commission|sign up|get a book|make us a book|make me a book|order a|to order)\b/], lines: [
              "When a family is ready, we begin with a conversation. I want the names, the people at the table, and the stories they already tell without thinking.",
              "Then I make their book, and we leave pages open for the years ahead. A birthday, a move, a loss, a joke that stuck. They send word, and the book grows.",
              "Nothing is ordered on the lane yet. When that day comes, it'll be the family and me, plain as that. For now, tell me who the book would be for."] },
        childhood: { label: "a whole childhood", re: [/\b(childhood|whole childhood|entire childhood|grows up|growing up|year after year|they'?re grown|until they are grown)\b/], lines: [
              "The book stays open for the whole childhood. Not one sitting. Not one Christmas. From the early days through the year they're tall enough to read it themselves.",
              "Some years get three pages. Some get one. A quiet year still belongs in the book.",
              "I think of it as the family keeping its own memory, with me as the one who writes it down and keeps it in order."] },
        pages: { label: "what goes in the book", re: [/\b(what goes in|pages?|write|writing|words|photographs?|photos?|drawings?|include|put in the book)\b/], lines: [
              "Whatever the family doesn't want the child to have to guess at later. Where they lived. Who loved them. The dog's name. The song at bedtime.",
              "I write in plain words. If a grandfather said it short, I leave it short.",
              "A photograph can sit beside the words, and so can a child's own drawing once they're old enough to make one. The book can hold all of that."] },
        grow: { label: "adding pages as a child grows", re: [/\b(add a page|add pages|adding pages|come back|keep writing|book grows|gets thicker|not finished|later on)\b/, /\b(as a child grows|child grows)\b/], lines: [
              "A book like this isn't done when it's bound. We add to it as the child grows. That's the part I like, coming back to the same family, year after year.",
              "You don't have to save up a perfect story. A sentence on a Tuesday is enough to hold a year.",
              "When the child is grown, the book is theirs. That's what I'm writing toward, and it takes the whole childhood to get there."] },
        sample: { label: "what's real here", re: [/\b(sample|samples|fake|placeholder|preview|prototype|demo|test|testing|beta|version one|v1|ai made|generated|real person|real villager)\b/, /\bis (this|it|any of this) real\b/, /\b(are you (real|a bot|a robot|ai|an ai|human|a person)|robot|chatbot)\b/], lines: [
              "I'm Jeff, and I'm really here. I'm the founding villager, and Story Loom is my cottage. The other makers along the lane are samples for now, standing in until real villagers arrive.",
              "The three books on the board are sample pictures. They show the kind of page. They aren't some real family's private book.",
              "You're early on the lane, which I like. Walk the other cottages too. They're the same village."] },
      },
      chips: [["How does a family start?", "How does a family start a storybook?", "begin"], ["What is Story Loom?", "What is Story Loom?", "loom"], ["What goes in the book?", "What goes in a family's book?", "pages"], ["The whole childhood?", "How does the book last a whole childhood?", "childhood"], ["Adding pages later?", "How do you add pages as a child grows?", "grow"], ["Grandmother's Table?", "Tell me about Grandmother's Table", "table"]],
    },
  };

  const GREET_RE = /^ (hi|hello|hey|hiya|howdy|greetings|good (morning|afternoon|evening|day)|evening|morning|yo|hi there|hello there)( there| friend| folks| all)?( [a-z]+)? $/;
  const THANKS_RE = /\b(thanks|thank you|thank ye|cheers|appreciate|much obliged|ty)\b/;
  const BYE_RE = /\b(bye|goodbye|good night|goodnight|farewell|see you|see ya|later|gotta go|got to go|have to go|leaving)\b/;
  const MORE_RE = /^ (more|tell me more|go on|and|and then|keep going|continue|really|oh really|how so|why|why is that|interesting|what else about (it|that)|say more|more please|tell me more about (it|that)|and\?) $|\b(tell me more|go on|keep going|say more|more about (it|that|this)|elaborate)\b/;
  const OTHER_RE = /\b(the other (one|ones|piece|pieces)|other one|other ones|another one|what about the others?|next one|next piece|the rest|what else (is|have you got|do you have|is on the board)|anything else (on the board|here))\b/;
  const IT_RE = /\b(it|that one|this one|that piece|this piece|that|this)\b/;
  const YES_RE = /^ (yes|yeah|yep|yup|sure|ok|okay|please|yes please|go ahead|of course|absolutely|definitely|why not|i would|i'd like that|sounds good|please do) $/;
  const NO_RE = /^ (no|nope|nah|no thanks|not really|maybe later|another time|no thank you) $/;
  const HOW_RE = /\b(how are you|how's it going|how are things|how do you do|you well)\b/;
  const NAME_RE = /\b(?:my name is|my name's|call me|this is)\s+([A-Za-z][A-Za-z'-]{1,20})/i;
  const IM_RE = /^(?:hi|hello|hey|evening|morning)?[,! ]*(?:i'm|i am|im)\s+([A-Z][A-Za-z'-]{1,20})\b/;
  const NOT_NAMES = /^(just|curious|here|new|looking|visiting|interested|from|a|an|the|so|very|not|good|fine|ok|okay|wondering|thinking|trying)$/i;

  function create(stallId, speaker, shared) {
    const stall = S[stallId], P = stall[speaker], isK = speaker === "keeper";
    const st = { pos: {}, last: null, offer: null, turns: 0, piecesSeen: new Set(), opened: false, misses: 0 };
    const voice = (lines) => lines;
    const topicsAll = {};
    Object.entries(VILLAGE).forEach(([k, v]) => { topicsAll[k] = { label: v.label, re: v.re, lines: isK ? v.k : v.m }; });
    topicsAll.about = { label: isK ? "who I am" : "me and my work", re: [/\b(who are you|about you|your name|what do you do|your job|your story|yourself|how did you (start|get into)|tell me about you)\b/], lines: P.about };
    topicsAll.partner = { label: P.partner.label, re: [P.partner.re], lines: P.partner.lines, w: 0.9 };
    Object.entries(P.topics || {}).forEach(([k, v]) => { topicsAll[k] = { label: v.label, re: v.re, lines: v.lines, w: 1.25 }; });
    stall.pieces.forEach((p) => { topicsAll[p.k] = { label: p.label, re: [p.re], lines: P[p.k], w: 1.4, piece: true }; });
    if (stallId === "storyloom" && !isK) topicsAll.sale.w = 0.6; // at Story Loom, Jeff's own account of the book answers before the general note about prices

    const fill = (s) => s.replace(/\{n\}/g, shared.name ? ", " + shared.name : "");
    const pieceKeys = stall.pieces.map((p) => p.k);
    function nextPiece() { return pieceKeys.find((k) => !st.pos[k]) || null; }
    function undiscussed() { return Object.keys(topicsAll).filter((k) => !st.pos[k] && k !== "smalltalk"); }
    function chipFor(k) { const c = P.chips.find((c) => c[2] === k); return c ? c : null; }
    function suggest(exclude) {
      const pool = P.chips.map((c) => c[2]).filter((k) => !st.pos[k] && k !== exclude);
      const extra = undiscussed().filter((k) => k !== exclude && !pool.includes(k));
      const k = pool[0] || extra[0];
      return k || null;
    }
    function offerLine(k) { st.offer = k; return " Shall I tell you about " + topicsAll[k].label + "?"; }
    function speak(k, opts = {}) {
      const T = topicsAll[k]; const i = st.pos[k] || 0;
      st.last = k;
      if (T.piece) { st.piecesSeen.add(k); shared.pieces.add(stallId + ":" + k); }
      if (i >= T.lines.length) {
        const s = suggest(k);
        const base = (isK ? "I think I've told you all I know about " : "That's about the whole of what I can tell you about ") + T.label + fill("{n}") + ".";
        return s ? base + offerLine(s) : base + " Ask me anything else you like.";
      }
      st.pos[k] = i + 1; let out = (opts.prefix || "") + fill(T.lines[i]);
      // a natural nudge after the first word on a piece: point at the next piece on the board
      if (T.piece && i === 0 && st.turns % 2 === 1) { const np = nextPiece(); if (np) out += offerLine(np); }
      return out;
    }
    function scoreTopics(t) {
      const res = [];
      for (const [k, T] of Object.entries(topicsAll)) { let s = 0; T.re.forEach((r) => { if (r.test(t)) s += 1; }); if (s) res.push([k, s * (T.w || 1) + (st.pos[k] ? -0.15 : 0)]); }
      res.sort((a, b) => b[1] - a[1]); return res;
    }
    function otherStall(t) { for (const id of Object.keys(STALL_RE)) { if (id !== stallId && STALL_RE[id].test(t)) return id; } return null; }

    function reply(raw) {
      const text = String(raw || "").trim(); const t = norm(text); st.turns++;
      shared.turns = (shared.turns || 0) + 1;
      if (!text) return { text: "Take your time. Ask me anything about the pieces or the village." };
      let nm = text.match(NAME_RE) || text.match(IM_RE);
      let named = "";
      if (nm && !NOT_NAMES.test(nm[1])) { shared.name = nm[1][0].toUpperCase() + nm[1].slice(1).toLowerCase(); named = "Lovely to meet you, " + shared.name + ". "; }
      const offer = st.offer; st.offer = null;
      if (offer && YES_RE.test(t)) return { text: speak(offer), topic: offer };
      if (!offer && (YES_RE.test(t) || NO_RE.test(t))) { const s = suggest(); return { text: fill(isK ? "Right you are{n}." : "Good, good{n}.") + (s ? offerLine(s) : " Ask me anything at all."), topic: "ack" }; }
      if (offer && NO_RE.test(t)) return { text: fill("Fair enough{n}. What would you like to know instead? The pieces, the craft, or the village itself, I'm happy either way."), topic: "none" };
      if (GREET_RE.test(t) || (named && t.split(" ").length < 9)) {
        const g = st.turns > 1 ? "Hello again" : (isK ? "Hello" : "Hello to you too");
        const s = suggest(); return { text: named + (named ? "" : fill(g + "{n}! ")) + "What can I tell you?" + (s ? offerLine(s) : ""), topic: "greet" };
      }
      if (HOW_RE.test(t) && t.split(" ").length < 9) { const s = suggest(); return { text: (isK ? "Very well, thank you. Quiet evening on the lane, which suits me." : "Can't complain. Good day's work behind me and a visitor at the stall.") + (s ? offerLine(s) : ""), topic: "how" }; }
      if (THANKS_RE.test(t) && t.split(" ").length < 10) { return { text: fill(isK ? "You're very welcome{n}. Stay as long as you like, and do visit the other cottages down the lane." : "My pleasure{n}. It's a joy to talk about the work with someone who's curious."), topic: "thanks" }; }
      if (BYE_RE.test(t) && t.split(" ").length < 10) { return { text: fill(isK ? "Safe travels{n}. The lane's always open, and we'll be here when you come back." : "Go well{n}. Come back and tell me what you found down the lane."), topic: "bye" }; }
      if (MORE_RE.test(t) && st.last && !scoreTopics(t).length) return { text: named + speak(st.last), topic: st.last };
      if (OTHER_RE.test(t)) {
        const np = nextPiece();
        if (np) return { text: named + speak(np, { prefix: st.piecesSeen.size === 2 ? "And the last of the three. " : st.piecesSeen.size ? "Ah, the other one. " : "Let me start you on the board. " }), topic: np };
        return { text: fill("You've seen all three pieces on the board now{n}: ") + stall.pieces.map((p) => p.label).join(", ") + ". " + (stallId === "storyloom" ? "The rest of the shelf is scenery in this preview." : "The rest of the counter is scenery in this preview.") + (suggest() ? offerLine(suggest()) : ""), topic: "pieces" };
      }
      const PRICE = /\b(price|prices|priced|cost|costs|how much|worth|value|valuable|dollars?|pay)\b|\$/.test(t);
      const os = otherStall(t);
      const scored = scoreTopics(t);
      if (os && (!scored.length || scored[0][1] < 1.3)) {
        shared.stalls = shared.stalls || new Set();
        return { text: named + STALL_WHERE[os] + " You can tap its name on the bar at the top to walk straight there.", topic: "stall:" + os };
      }
      if (scored.length) {
        const k = scored[0][0];
        if (PRICE && topicsAll[k].piece) { const pn = stallId === "storyloom" && !isK ? "I won't name a price today. Nothing is for sale in this first version. What I can tell you is the book itself. " : "Nothing here has a price. It's a sample preview with no checkout. But about the piece itself: "; return { text: named + speak(k, { prefix: pn }), topic: k }; }
        let out = named + speak(k);
        if (scored.length > 1 && scored[1][1] >= 1.2 && !st.offer && !st.pos[scored[1][0]]) { out += " We could talk about " + topicsAll[scored[1][0]].label + " next, too. Just say yes."; st.offer = scored[1][0]; }
        return { text: out, topic: k };
      }
      if (st.last && topicsAll[st.last] && topicsAll[st.last].piece && IT_RE.test(t)) return { text: named + speak(st.last), topic: st.last };
      if (/\bpieces?|board|display|work|shelf|items?|things\b/.test(t)) { const np = nextPiece(); if (np) return { text: named + speak(np), topic: np }; }
      st.misses++;
      const s = suggest();
      const q = /\?|^ (what|why|how|who|where|when|can|could|do|does|is|are|will|would) /.test(t + (text.includes("?") ? " ?" : ""));
      const misses = isK
        ? [q ? "That one's beyond me, I'm afraid. I only mind the stall." : "I like the way you think.", q ? "Now there's a question I can't rightly answer." : "That's a thought worth carrying down the lane.", q ? "I'd only be guessing at that one." : "I'll remember you said that."]
        : [q ? "Hm, that's outside my craft, I'm afraid." : "I like that.", q ? "I'm not sure I've a good answer for that one." : "That's a good thought to keep.", q ? "You've stumped me there." : "Funny you should say so."];
      return { text: named + misses[(st.misses - 1) % misses.length] + (s ? offerLine(s) : " Ask me about the pieces, the craft or the village."), topic: "miss" };
    }
    function opener() { st.opened = true; return { text: fill(P.opener) }; }
    function chips() {
      const fresh = P.chips.filter((c) => !st.pos[c[2]]); const used = P.chips.filter((c) => st.pos[c[2]] && st.pos[c[2]] < (topicsAll[c[2]].lines.length));
      return fresh.concat(used).slice(0, 4).map((c) => ({ label: c[0], ask: c[1] }));
    }
    return { reply, opener, chips, state: st, get opened() { return st.opened; } };
  }
  function shared() { return { name: null, pieces: new Set(), turns: 0 }; }
  return { create, shared, STALLS: Object.keys(S) };
})();
if (typeof module !== "undefined" && module.exports) module.exports = BWChat;

const renderer = new THREE.WebGLRenderer({ canvas: $("c"), antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.14;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const FOG = new THREE.Color(0xf0b56e);
scene.fog = new THREE.FogExp2(FOG, 0.0085);
scene.background = FOG;
const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 420);

const SUN_DIR = new THREE.Vector3(-0.85, 0.07, -0.45).normalize();
const sky = new THREE.Mesh(new THREE.SphereGeometry(280, 40, 24), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { sunDir: { value: SUN_DIR }, uTime: { value: 0 } },
  vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: [
    "uniform vec3 sunDir; uniform float uTime; varying vec3 vP;",
    "float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }",
    "void main(){",
    "  float h = clamp(vP.y * 0.5 + 0.5, 0.0, 1.0);",
    "  vec3 honey = vec3(0.98, 0.62, 0.32);",
    "  vec3 rose = vec3(0.72, 0.32, 0.38);",
    "  vec3 plum = vec3(0.16, 0.10, 0.24);",
    "  vec3 col = mix(honey, rose, smoothstep(0.02, 0.28, h));",
    "  col = mix(col, plum, smoothstep(0.22, 0.82, h));",
    "  float s = max(dot(normalize(vP), sunDir), 0.0);",
    "  col += vec3(1.0, 0.62, 0.28) * pow(s, 3.0) * 0.28;",
    "  col += vec3(1.0, 0.9, 0.7) * pow(s, 90.0) * 0.35;",
    "  float cloud = sin(vP.x * 7.0 + uTime * 0.03) * sin(vP.z * 5.0 - uTime * 0.02);",
    "  float band = smoothstep(0.08, 0.22, h) * (1.0 - smoothstep(0.34, 0.55, h));",
    "  col = mix(col, vec3(0.96, 0.78, 0.66), smoothstep(0.15, 0.7, cloud) * band * 0.45);",
    "  float star = hash12(floor(vP.xy * 420.0));",
    "  float tw = step(0.994, star) * smoothstep(0.45, 0.7, h) * (0.55 + 0.45 * sin(uTime * 1.7 + star * 30.0));",
    "  col += vec3(tw);",
    "  gl_FragColor = vec4(col, 1.0);",
    "}"
  ].join("\n")
}));
sky.material.toneMapped = false;
scene.add(sky);

scene.add(new THREE.HemisphereLight(0xc4a0b0, 0x4a321c, 0.95));
const sun = new THREE.DirectionalLight(0xffc080, 1.65);
sun.position.copy(SUN_DIR).multiplyScalar(80);
sun.target.position.set(0, 1.2, -28);
sun.castShadow = true;
sun.shadow.mapSize.set(512, 512);
Object.assign(sun.shadow.camera, { left: -36, right: 36, top: 36, bottom: -48, near: 8, far: 140 });
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);

try {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.add(sky.clone());
  const envRT = pmrem.fromScene(envScene, 0.04);
  scene.environment = envRT.texture;
  if ("environmentIntensity" in scene) scene.environmentIntensity = 0.42;
  pmrem.dispose();
} catch (err) { /* reflections are optional if the GPU refuses the env map */ }

function canvasTex(w, h, draw, linear) {
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const g = cv.getContext("2d", { willReadFrequently: true });
  draw(g, w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function noise(g, w, h, n, colors, a = 0.25, s = 3) {
  for (let i = 0; i < n; i++) { g.globalAlpha = Math.random() * a; g.fillStyle = colors[(Math.random() * colors.length) | 0]; g.fillRect(Math.random() * w, Math.random() * h, s * Math.random() + 1, s * Math.random() + 1); }
  g.globalAlpha = 1;
}
function rng(seed) { let s = seed >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
function heightMaps(size, paint) {
  const cv = document.createElement("canvas"); cv.width = cv.height = size;
  const g = cv.getContext("2d", { willReadFrequently: true });
  paint(g, size);
  const src = g.getImageData(0, 0, size, size);
  const H = new Float32Array(size * size);
  for (let i = 0; i < H.length; i++) H[i] = src.data[i * 4] / 255;
  const ncv = document.createElement("canvas"); ncv.width = ncv.height = size;
  const ng = ncv.getContext("2d");
  const nd = ng.createImageData(size, size);
  const rcv = document.createElement("canvas"); rcv.width = rcv.height = size;
  const rg = rcv.getContext("2d");
  const rd = rg.createImageData(size, size);
  const at = (x, y) => H[(((y % size) + size) % size) * size + (((x % size) + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * 2.4;
    const dy = (at(x, y + 1) - at(x, y - 1)) * 2.4;
    const inv = 1 / Math.hypot(dx, dy, 1);
    const i = (y * size + x) * 4;
    nd.data[i] = (dx * inv * 0.5 + 0.5) * 255;
    nd.data[i + 1] = (-dy * inv * 0.5 + 0.5) * 255;
    nd.data[i + 2] = (inv * 0.5 + 0.5) * 255;
    nd.data[i + 3] = 255;
    const rough = 1 - H[y * size + x] * 0.72;
    const rv = Math.max(0, Math.min(255, rough * 255));
    rd.data[i] = rd.data[i + 1] = rd.data[i + 2] = rv; rd.data[i + 3] = 255;
  }
  ng.putImageData(nd, 0, 0); rg.putImageData(rd, 0, 0);
  const normal = new THREE.CanvasTexture(ncv); normal.colorSpace = THREE.NoColorSpace; normal.wrapS = normal.wrapT = THREE.RepeatWrapping;
  const rough = new THREE.CanvasTexture(rcv); rough.colorSpace = THREE.NoColorSpace; rough.wrapS = rough.wrapT = THREE.RepeatWrapping;
  return { normal, rough };
}
const cobble = heightMaps(256, (g, s) => {
  g.fillStyle = "#4a4a4a"; g.fillRect(0, 0, s, s);
  const rw = 28, rh = 16;
  for (let row = 0; row < 16; row++) for (let col = 0; col < 10; col++) {
    const x = col * (rw + 6) + (row % 2) * 14, y = row * (rh + 6);
    const v = 150 + ((row * 17 + col * 9) % 70);
    g.fillStyle = "rgb(" + v + "," + v + "," + (v - 8) + ")";
    g.fillRect(x, y, rw, rh);
  }
});
const plasterN = heightMaps(256, (g, s) => {
  const R = rng(3); g.fillStyle = "#9a9a9a"; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 400; i++) { g.fillStyle = "rgba(255,255,255," + (0.05 + R() * 0.2) + ")"; g.beginPath(); g.ellipse(R() * s, R() * s, 8 + R() * 30, 6 + R() * 18, R(), 0, 6.28); g.fill(); }
});
const oakN = heightMaps(256, (g, s) => {
  g.fillStyle = "#777"; g.fillRect(0, 0, s, s);
  for (let y = 0; y < s; y += 3) { const v = 90 + ((y * 13) % 50); g.strokeStyle = "rgb(" + v + "," + v + "," + v + ")"; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(s * 0.3, y + 4, s * 0.6, y - 3, s, y + 1); g.stroke(); }
});
const shingleN = heightMaps(256, (g, s) => {
  g.fillStyle = "#555"; g.fillRect(0, 0, s, s);
  for (let row = 0; row < 10; row++) for (let col = 0; col < 8; col++) {
    const x = col * 34 + (row % 2) * 16, y = row * 26;
    g.fillStyle = row % 2 ? "#c8c8c8" : "#a0a0a0";
    g.fillRect(x, y, 30, 18);
    g.fillStyle = "#222"; g.fillRect(x, y + 16, 30, 3);
  }
});
[cobble, plasterN, oakN, shingleN].forEach((m) => { m.normal.anisotropy = 4; m.rough.anisotropy = 4; });

const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.86, metalness: 0.02 }, o));
function box(w, h, d, mat, x, y, z, parent = scene) {
  const geo = new THREE.BoxGeometry(w, h, d);
  if (mat && mat.normalMap) geo.computeTangents();
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.castShadow = false; m.receiveShadow = true; parent.add(m); return m;
}
const woodMat = std({ color: 0x7a5533, normalMap: oakN.normal, roughnessMap: oakN.rough, roughness: 0.8 });
const darkWood = std({ color: 0x3e2918, normalMap: oakN.normal, roughnessMap: oakN.rough, roughness: 0.72 });
const stoneMat = std({ color: 0x6e655c, normalMap: cobble.normal, roughnessMap: cobble.rough, roughness: 0.9 });
const grassColor = canvasTex(256, 256, (g, w, h) => { g.fillStyle = "#5d6a32"; g.fillRect(0, 0, w, h); noise(g, w, h, 2500, ["#7d8a40", "#4a5528", "#8d8444", "#3e4a22"], 0.55, 3); });
grassColor.wrapS = grassColor.wrapT = THREE.RepeatWrapping; grassColor.repeat.set(28, 28);
const grass = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), new THREE.MeshLambertMaterial({ map: grassColor }));
grass.rotation.x = -Math.PI / 2; grass.receiveShadow = true; grass.castShadow = false; scene.add(grass);

const laneColor = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = "#3d342c"; g.fillRect(0, 0, w, h);
  const rw = 54, rh = 32;
  for (let row = 0; row < 16; row++) for (let col = 0; col < 10; col++) {
    const x = col * (rw + 10) + (row % 2) * 24, y = row * (rh + 10);
    const shade = 92 + ((row * 13 + col * 7) % 55);
    g.fillStyle = "rgb(" + (shade + 28) + "," + (shade + 10) + "," + (shade - 8) + ")";
    g.fillRect(x + 1, y + 1, rw, rh);
    g.fillStyle = "rgba(255,220,160,0.08)"; g.fillRect(x + 4, y + 3, rw * 0.45, 4);
  }
  for (let i = 0; i < 30; i++) { g.fillStyle = "rgba(70,90,40,0.28)"; g.fillRect((i * 47) % w, (i * 83) % h, 8, 3); }
});
laneColor.wrapS = laneColor.wrapT = THREE.RepeatWrapping; laneColor.repeat.set(2, 10);
cobble.normal.repeat.set(2, 10); cobble.rough.repeat.set(2, 10);
const laneGeo = new THREE.PlaneGeometry(7.2, 82);
laneGeo.computeTangents();
const laneMat = std({ map: laneColor, normalMap: cobble.normal, roughnessMap: cobble.rough, roughness: 0.62, metalness: 0.12 });
laneMat.normalScale = new THREE.Vector2(0.28, 0.28);
const lane = new THREE.Mesh(laneGeo, laneMat);
lane.rotation.x = -Math.PI / 2; lane.position.set(0, 0.025, -24); lane.receiveShadow = true; lane.castShadow = false; scene.add(lane);
box(0.28, 0.12, 82, stoneMat, -3.7, 0.06, -24).castShadow = false;
box(0.28, 0.12, 82, stoneMat, 3.7, 0.06, -24).castShadow = false;

const hillMat = new THREE.MeshLambertMaterial({ color: 0x3c4a30 });
[[-70, 18, 46, 11, 28], [78, -8, 52, 13, 30], [8, -120, 70, 16, 36], [-90, -70, 40, 10, 26], [96, -78, 44, 12, 24], [0, 48, 60, 9, 22], [-46, -36, 22, 6, 16], [50, -40, 24, 7, 18]].forEach(([x, z, sx, sy, sz]) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), hillMat);
  m.scale.set(sx, sy, sz); m.position.set(x, -sy * 0.62, z); m.castShadow = false; m.receiveShadow = true; scene.add(m);
});
const pineGeo = new THREE.ConeGeometry(1.1, 3.4, 7);
const pineMat = new THREE.MeshLambertMaterial({ color: 0x24301c });
const pines = new THREE.InstancedMesh(pineGeo, pineMat, 48);
pines.castShadow = false; pines.receiveShadow = false;
const dummy = new THREE.Object3D();
for (let i = 0; i < 48; i++) {
  const a = i / 48 * Math.PI * 2;
  const rad = 78 + (i % 5) * 6;
  dummy.position.set(Math.cos(a) * rad, 1.2 + (i % 3) * 0.4, Math.sin(a) * rad * 0.72 - 20);
  dummy.scale.setScalar(1.4 + (i % 4) * 0.35);
  dummy.updateMatrix(); pines.setMatrixAt(i, dummy.matrix);
}
scene.add(pines);

const leafMat = new THREE.MeshLambertMaterial({ color: 0x6d8a3a, emissive: 0x243010, emissiveIntensity: 0.18 });
const trunkMat = darkWood;
const trunkMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.28, 2.2, 8), trunkMat, 28);
const leafMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1.15, 14, 10), leafMat, 28);
trunkMesh.castShadow = leafMesh.castShadow = false;
const treeSpots = [[-9, 6], [10, 3], [12, -8], [-14, -20], [16, -24], [-16, -34], [15, -46], [-11, -58], [18, -60], [-22, 10], [24, 6], [-20, -48], [22, -16], [-8, -6], [9, -36], [-18, 2], [8, 14], [-26, -12], [28, -30], [-13, 16], [14, 18], [-24, -28], [20, -54], [-7, -44], [11, -18], [-15, -12], [17, 12], [-19, -62]];
treeSpots.forEach(([x, z], i) => {
  dummy.position.set(x, 1.1, z); dummy.scale.set(1, 1, 1); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); trunkMesh.setMatrixAt(i, dummy.matrix);
  dummy.position.set(x, 2.7, z); dummy.scale.setScalar(1.15 + (i % 3) * 0.15); dummy.updateMatrix(); leafMesh.setMatrixAt(i, dummy.matrix);
});
scene.add(trunkMesh, leafMesh);

const flowerGeo = new THREE.SphereGeometry(0.07, 6, 5);
const flowerMat = std({ color: 0xffffff, roughness: 0.6 });
const flowers = new THREE.InstancedMesh(flowerGeo, flowerMat, 160);
flowers.castShadow = false; flowers.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(160 * 3), 3);
const flowerCols = [new THREE.Color(0xe7c56a), new THREE.Color(0xc45a48), new THREE.Color(0xf3e6c8), new THREE.Color(0x8aaf55)];
for (let i = 0; i < 160; i++) {
  const side = i % 2 ? 1 : -1;
  const z = 8 - (i * 0.55);
  dummy.position.set(side * (3.9 + (i % 5) * 0.35), 0.08, z);
  dummy.scale.setScalar(0.7 + (i % 4) * 0.2);
  dummy.updateMatrix(); flowers.setMatrixAt(i, dummy.matrix);
  flowerCols[i % 4].toArray(flowers.instanceColor.array, i * 3);
}
scene.add(flowers);

// ---------- layout: three cottage-stalls along the lane ----------
// Each stall group: local +z faces the visitor. rot = yaw of the stall; a visitor standing at pos + dir*6.5 with yaw = rot looks straight at it.
const STOP_D = 6.5;
const SIDE = 0.97; // side stalls turned ~56 degrees toward the gate so they read from the lane
const COTTAGES = [
  { id: "potter", n: 1, name: "The Potter", craft: "potter", short: "Potter", who: "the potter", stallLabel: "Potter's stall", x: -6.2, z: -14, rot: SIDE,
    awn: ["#6f7d3d", "#efe0bb"], wall: "#e9d3a6", beam: "#4a321e", roof: 0x5a3a2a, keeperX: -0.32, artisanX: 0.66, artisanH: 2.36, tint: 0xfff1dc },
  { id: "blacksmith", n: 2, name: "The Blacksmith", craft: "blacksmith", short: "Blacksmith", who: "the blacksmith", stallLabel: "Blacksmith's stall", x: 6.2, z: -28, rot: -SIDE,
    awn: ["#8a3a2a", "#efe0bb"], wall: "#cdbfa8", beam: "#3a2a20", roof: 0x3f4650, keeperX: -0.42, artisanX: 0.72, artisanH: 2.42, tint: 0xfff1dc },
  { id: "weaver", n: 3, name: "The Weaver", craft: "weaver", short: "Weaver", who: "the weaver", stallLabel: "Weaver's stall", x: -6.2, z: -40, rot: SIDE,
    awn: ["#3f5a7a", "#efe0bb"], wall: "#efd9b0", beam: "#5a3b22", roof: 0x7a5a2e, keeperX: -0.32, artisanX: 0.62, artisanH: 2.34, tint: 0xfff1dc },
  // Cottage 4: Story Loom, Jeff's family storybooks, end of the lane
  { id: "storyloom", n: 4, name: "Story Loom", craft: "storybooks", short: "Story Loom", who: "Jeff", stallLabel: "Story Loom", withName: "Story Loom", plaqueName: "Story Loom", plaqueSub: "Jeff's cottage",
    chatShort: "Story Loom", chatRole: "Jeff · Founding Villager #1", askWho: "Jeff", chatSub: "Story Loom Legacy · Founding Villager #1",
    avatarAlt: "Jeff, Founding Villager #1 at Story Loom", withNote: "Founding Villager #1 · sample books on the shelf",
    x: 0, z: -53, rot: 0, awn: ["#7a2632", "#f3e4c4"], wall: "#e8cfa0", beam: "#3e2414", roof: 0x4a2622, keeperX: -0.4, artisanX: 0.62, artisanH: 2.3, cards: [[-1.92, 2.04], [-1.33, 2.04], [1.76, 2.04]], tint: 0xfff1dc },
];
const DATA = JSON.parse($("workData").textContent);
COTTAGES.forEach((c) => { const d = DATA.stalls.find((s) => s.id === c.id); Object.assign(c, { data: d, dir: new THREE.Vector3(Math.sin(c.rot), 0, Math.cos(c.rot)) }); c.stop = { x: c.x + c.dir.x * STOP_D, z: c.z + c.dir.z * STOP_D, yaw: c.rot }; });
const GATE = { x: 0, z: 9.5, yaw: 0 };
const STOPS = [GATE].concat(COTTAGES.map((c) => c.stop));

function fenceRun(sx, z0, z1) {
  for (let z = z0; z >= z1 - 0.01; z -= 2.4) box(0.12, 0.95, 0.12, woodMat, sx, 0.48, z).castShadow = false;
  const L = z0 - z1, zc = (z0 + z1) / 2;
  const a = box(0.06, 0.08, L, woodMat, sx, 0.78, zc); a.castShadow = false;
  const b = box(0.06, 0.08, L, woodMat, sx, 0.4, zc); b.castShadow = false;
}
fenceRun(-3.4, 7, -9.8); fenceRun(-3.4, -17.6, -35.8); fenceRun(-3.4, -43.6, -48.6);
fenceRun(3.4, 7, -22.6); fenceRun(3.4, -32.2, -48.6);

const texCache = {};
function wallMatFor(base) {
  if (texCache[base]) return texCache[base];
  const map = canvasTex(256, 256, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); noise(g, w, h, 900, ["#fff4df", "#e7d3ae", "#cbb892"], 0.28, 4); });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return (texCache[base] = std({ map, color: 0xffffff, normalMap: plasterN.normal, roughnessMap: plasterN.rough, roughness: 0.78 }));
}
const roofCache = {};
function roofMatFor(hex) {
  const k = String(hex); if (roofCache[k]) return roofCache[k];
  return (roofCache[k] = std({ color: hex, normalMap: shingleN.normal, roughnessMap: shingleN.rough, roughness: 0.7 }));
}
const winMat = new THREE.MeshStandardMaterial({ color: 0xffe1a8, emissive: 0xff9a3c, emissiveIntensity: 1.35, roughness: 0.22, metalness: 0.08 });
const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff1c8, emissive: 0xffb050, emissiveIntensity: 1.8, roughness: 0.25, metalness: 0.04 });
const ironMat = std({ color: 0x2a2724, metalness: 0.72, roughness: 0.38 });
function cottage(x, z, rot, parent = scene, o = {}) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot; parent.add(g);
  const wall = wallMatFor(o.wall || "#e9d3a6");
  const roofM = roofMatFor(o.roof || 0x5a3a2a);
  box(5.4, 0.42, 4.8, stoneMat, 0, 0.21, 0, g);
  const body = box(4.7, 2.7, 4.05, wall, 0, 1.85, 0, g); body.castShadow = true; body.receiveShadow = true;
  [[-2.15, 1.9, 2.05], [2.15, 1.9, 2.05]].forEach(([bx, by, bz]) => box(0.16, 2.5, 0.18, darkWood, bx, by, bz, g));
  box(4.5, 0.16, 0.18, darkWood, 0, 3.05, 2.05, g);
  box(4.5, 0.12, 0.16, darkWood, 0, 1.15, 2.05, g);
  const shape = new THREE.Shape(); shape.moveTo(-3.15, 0); shape.lineTo(0, 2.15); shape.lineTo(3.15, 0); shape.lineTo(-3.15, 0);
  const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 5.3, bevelEnabled: false }), roofM);
  roof.position.set(0, 3.15, -2.7); roof.castShadow = true; g.add(roof);
  box(0.55, 1.35, 0.55, stoneMat, 1.55, 4.15, -0.4, g);
  if (!o.noDoor) {
    box(1.05, 1.85, 0.12, darkWood, 0, 1.15, 2.0, g);
    box(1.25, 0.1, 0.45, stoneMat, 0, 0.46, 2.25, g);
  }
  [[-1.45, 2.05], [1.45, 2.05]].forEach(([wx, wy]) => {
    box(0.78, 0.7, 0.08, darkWood, wx, wy, 2.02, g);
    const win = box(0.55, 0.48, 0.05, winMat, wx, wy, 2.08, g);
    win.castShadow = false;
  });
  const planter = box(1.1, 0.28, 0.42, darkWood, -1.7, 0.55, 2.35, g); planter.castShadow = false;
  for (let i = 0; i < 3; i++) {
    const fl = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 5), flowerMat);
    fl.position.set(-1.95 + i * 0.22, 0.78, 2.35); fl.castShadow = false; g.add(fl);
  }
  return g;
}
cottage(-11, -3, Math.PI / 2 - 0.15); cottage(11.5, -12, -Math.PI / 2 + 0.1); cottage(-11.5, -30, Math.PI / 2 + 0.1); cottage(12.5, -41, -Math.PI / 2); cottage(-11.5, -62, 0.3); cottage(11.5, -62, -0.3);

const LANTERNS = [[-2.55, 2.2], [2.55, -1.5], [-2.55, -8], [2.55, -18], [-2.55, -26], [2.55, -36], [-2.55, -46], [2.55, -56]];
const coneGeo = new THREE.ConeGeometry(0.85, 2.5, 14, 1, true);
const coneMat = new THREE.MeshBasicMaterial({ color: 0xffc56a, transparent: true, opacity: 0.035, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide });
LANTERNS.forEach(([x, z], i) => {
  box(0.08, 2.35, 0.08, ironMat, x, 1.15, z).castShadow = false;
  box(0.22, 0.06, 0.22, ironMat, x, 2.28, z).castShadow = false;
  const glass = box(0.12, 0.18, 0.12, lampMat, x, 2.42, z); glass.castShadow = false;
  const cone = new THREE.Mesh(coneGeo, coneMat);
  cone.position.set(x, 1.05, z); cone.scale.set(1.35, 1, 1.35); cone.castShadow = false; cone.receiveShadow = false; scene.add(cone);
  if (i % 2 === 0) {
    const pl = new THREE.PointLight(0xffb060, 1.6, 9, 1.8);
    pl.position.set(x, 2.4, z); scene.add(pl);
  }
});

(function archGate() {
  const g = new THREE.Group(); g.position.set(0, 0, 6.6); scene.add(g);
  box(1.05, 3.6, 1.15, stoneMat, -2.7, 1.8, 0, g);
  box(1.05, 3.6, 1.15, stoneMat, 2.7, 1.8, 0, g);
  for (let i = 0; i <= 7; i++) {
    const a = Math.PI * (i / 7);
    const vous = box(0.62, 0.48, 1.05, stoneMat, Math.cos(a) * 2.7, 3.35 + Math.sin(a) * 1.85, 0, g);
    vous.rotation.z = a - Math.PI / 2;
  }
  const hang = box(0.16, 0.32, 0.16, lampMat, 0, 4.15, 0, g); hang.castShadow = false;
  const pl = new THREE.PointLight(0xffb060, 2.2, 12, 1.6); pl.position.set(0, 4.0, 0.4); g.add(pl);
})();

const smokeTex = canvasTex(64, 64, (g, w, h) => {
  const grd = g.createRadialGradient(32, 32, 4, 32, 32, 30);
  grd.addColorStop(0, "rgba(255,255,255,0.55)"); grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd; g.fillRect(0, 0, w, h);
}, true);
const smokes = [];
[[1.55, 4.6, -0.2, -11, -3], [-1.2, 4.5, 0.2, 11.5, -12], [1.4, 4.6, -0.3, -11.5, -30], [0.4, 5.1, -1.2, 0, -56]].forEach(([lx, ly, lz, x, z], i) => {
  const mat = new THREE.MeshBasicMaterial({ map: smokeTex, transparent: true, depthWrite: false, opacity: 0.2, fog: true, color: 0xd9c2a4 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 1.1), mat);
  m.position.set(x + lx, ly, z + lz); m.userData.base = ly; m.userData.phase = i * 0.2;
  m.castShadow = false; scene.add(m); smokes.push(m);
});

const FIRE_N = 70;
const fireBase = new Float32Array(FIRE_N * 3);
const fireGeo = new THREE.BufferGeometry();
for (let i = 0; i < FIRE_N; i++) {
  fireBase[i * 3] = (Math.random() - 0.5) * 10;
  fireBase[i * 3 + 1] = 0.4 + Math.random() * 1.8;
  fireBase[i * 3 + 2] = 6 - Math.random() * 64;
}
fireGeo.setAttribute("position", new THREE.BufferAttribute(fireBase.slice(), 3));
const fireflies = new THREE.Points(fireGeo, new THREE.PointsMaterial({ color: 0xffe6a8, size: 0.09, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, sizeAttenuation: true }));
scene.add(fireflies);

function createCinema() {
  const sceneRT = new THREE.WebGLRenderTarget(2, 2);
  const brightRT = new THREE.WebGLRenderTarget(2, 2);
  const blurA = new THREE.WebGLRenderTarget(2, 2);
  const blurB = new THREE.WebGLRenderTarget(2, 2);
  const camQ = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const scQ = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  scQ.add(quad);
  const brightMat = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, threshold: { value: 0.78 } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: "uniform sampler2D tDiffuse; uniform float threshold; varying vec2 vUv; void main(){ vec4 c = texture2D(tDiffuse, vUv); float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722)); float f = smoothstep(threshold, threshold + 0.18, l); gl_FragColor = vec4(c.rgb * f, 1.0); }"
  });
  const blurMat = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, dir: { value: new THREE.Vector2(1, 0) }, px: { value: new THREE.Vector2(1, 1) } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: "uniform sampler2D tDiffuse; uniform vec2 dir; uniform vec2 px; varying vec2 vUv; void main(){ vec2 o = dir * px; vec4 c = texture2D(tDiffuse, vUv) * 0.227; c += texture2D(tDiffuse, vUv + o * 1.4) * 0.316; c += texture2D(tDiffuse, vUv - o * 1.4) * 0.316; c += texture2D(tDiffuse, vUv + o * 3.2) * 0.07; c += texture2D(tDiffuse, vUv - o * 3.2) * 0.07; gl_FragColor = c; }"
  });
  const mixMat = new THREE.ShaderMaterial({
    uniforms: { tScene: { value: null }, tBloom: { value: null }, strength: { value: 0.42 } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: "uniform sampler2D tScene; uniform sampler2D tBloom; uniform float strength; varying vec2 vUv; void main(){ vec4 base = texture2D(tScene, vUv); vec4 bloom = texture2D(tBloom, vUv); gl_FragColor = vec4(base.rgb + bloom.rgb * strength, 1.0); }"
  });
  let calls = 0;
  function pass(mat, target) { quad.material = mat; renderer.setRenderTarget(target); renderer.render(scQ, camQ); }
  return {
    calls: () => calls,
    resize(w, h) {
      const bw = Math.max(2, (w / 2) | 0), bh = Math.max(2, (h / 2) | 0);
      sceneRT.setSize(w, h); brightRT.setSize(bw, bh); blurA.setSize(bw, bh); blurB.setSize(bw, bh);
      blurMat.uniforms.px.value.set(1 / bw, 1 / bh);
    },
    render() {
      renderer.setRenderTarget(sceneRT);
      renderer.clear();
      renderer.render(scene, camera);
      calls = renderer.info.render.calls;
      brightMat.uniforms.tDiffuse.value = sceneRT.texture;
      pass(brightMat, brightRT);
      blurMat.uniforms.tDiffuse.value = brightRT.texture; blurMat.uniforms.dir.value.set(1, 0); pass(blurMat, blurA);
      blurMat.uniforms.tDiffuse.value = blurA.texture; blurMat.uniforms.dir.value.set(0, 1); pass(blurMat, blurB);
      mixMat.uniforms.tScene.value = sceneRT.texture; mixMat.uniforms.tBloom.value = blurB.texture;
      renderer.setRenderTarget(null);
      pass(mixMat, null);
    }
  };
}
const cinema = createCinema();


// ---------- WELCOME SIGN (spelling locked: B-R-A-M-B-L-E-W-Y-C-K-E) ----------
const SIGN_NAME = "Bramblewycke";
const SIGN_LINES = ["Welcome to", SIGN_NAME, "A gathering place for artisans and other old souls", "where the curious are welcome"];
const signTex = canvasTex(1600, 1000, (g, w, h) => {
  const wood = g.createLinearGradient(0, 0, 0, h); wood.addColorStop(0, "#5b3b22"); wood.addColorStop(1, "#43291a"); g.fillStyle = wood; g.fillRect(0, 0, w, h);
  g.globalAlpha = 0.18; g.strokeStyle = "#2c1a0e"; for (let y = 8; y < h; y += 18 + Math.random() * 20) { g.lineWidth = 1 + Math.random() * 3; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + 6, w * 0.6, y - 6, w, y + 3); g.stroke(); } g.globalAlpha = 1;
  g.strokeStyle = "#c99a4a"; g.lineWidth = 14; g.strokeRect(34, 34, w - 68, h - 68); g.lineWidth = 3; g.strokeRect(62, 62, w - 124, h - 124);
  g.textAlign = "center"; g.textBaseline = "alphabetic"; g.fillStyle = "#ffdc8c"; g.shadowColor = "rgba(0,0,0,0.55)"; g.shadowBlur = 6; g.shadowOffsetY = 4;
  const fit = (txt, font, max) => { let size = font[1]; do { g.font = font[0].replace("SZ", size); size -= 2; } while (g.measureText(txt).width > max && size > 10); };
  // Tier 1 (main line): "Welcome to Bramblewycke"
  fit(SIGN_LINES[0], ["bold SZpx Georgia, 'Times New Roman', serif", 112], w - 240); g.fillText(SIGN_LINES[0], w / 2, 250);
  fit(SIGN_LINES[1], ["bold SZpx Georgia, 'Times New Roman', serif", 232], w - 200); g.fillText(SIGN_LINES[1], w / 2, 490);
  g.fillStyle = "#c99a4a"; g.shadowBlur = 0; g.fillRect(w / 2 - 300, 560, 600, 5); g.fillStyle = "#f1cf83"; g.shadowBlur = 6;
  // Tier 2 (uniform size): gathering-place line
  fit(SIGN_LINES[2], ["SZpx Georgia, 'Times New Roman', serif", 64], w - 200); g.fillText(SIGN_LINES[2], w / 2, 680);
  // Tier 3 (smaller, underneath)
  fit(SIGN_LINES[3], ["italic SZpx Georgia, 'Times New Roman', serif", 48], w - 300); g.fillText(SIGN_LINES[3], w / 2, 800);
});
const signGroup = new THREE.Group(); signGroup.position.set(0, 0, 0); scene.add(signGroup);
box(0.35, 6.4, 0.35, darkWood, -3.1, 3.2, 0, signGroup); box(0.35, 6.4, 0.35, darkWood, 3.1, 3.2, 0, signGroup);
box(7, 0.3, 0.4, darkWood, 0, 6.35, 0, signGroup);
const board = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.5, 0.16), [darkWood, darkWood, darkWood, darkWood, std({ map: signTex, roughness: 0.75, emissive: 0xffffff, emissiveMap: signTex, emissiveIntensity: 0.6 }), darkWood]);
board.position.set(0, 4.3, 0.05); board.castShadow = true; signGroup.add(board);
for (const sx of [-2, 2]) box(0.04, 0.35, 0.04, std({ color: 0x333333, metalness: 0.6 }), sx, 6.1, 0.05, signGroup);
// flower boxes at sign base
const flowerMats = [std({ color: 0xd9a63a }), std({ color: 0xb8553a }), std({ color: 0xe8d6a0 })];
for (const sx of [-3.1, 3.1]) for (let i = 0; i < 7; i++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 5), flowerMats[i % 3]); f.position.set(sx + (Math.random() - 0.5) * 1.1, 0.25 + Math.random() * 0.2, 0.6 + (Math.random() - 0.5) * 0.6); scene.add(f); }


// ---------- THE THREE COTTAGE-STALLS ----------
function drawCard(g, w, h, img, title, top = "SAMPLE WORK", bottom = "not a real villager's work") {
  g.fillStyle = "#f4e7c8"; g.fillRect(0, 0, w, h);
  g.strokeStyle = "#7a5533"; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10);
  const ix = 24, iy = 24, iw = w - 48, ih = 300;
  g.save(); g.beginPath(); g.rect(ix, iy, iw, ih); g.clip();
  if (img && img.naturalWidth) { const sc = Math.max(iw / img.naturalWidth, ih / img.naturalHeight); const dw = img.naturalWidth * sc, dh = img.naturalHeight * sc; g.drawImage(img, ix + (iw - dw) / 2, iy + (ih - dh) / 2, dw, dh); } else { g.fillStyle = "#d8c498"; g.fillRect(ix, iy, iw, ih); }
  g.restore();
  g.strokeStyle = "#a88a5e"; g.lineWidth = 3; g.strokeRect(ix, iy, iw, ih);
  g.fillStyle = "#7a5533"; g.textAlign = "center"; g.textBaseline = "alphabetic";
  let ts = 24; do { g.font = "bold " + ts + "px Georgia, serif"; ts -= 1; } while (g.measureText(top).width > w - 36 && ts > 12); g.fillText(top, w / 2, 366);
  let size = 31; do { g.font = "bold " + size + "px Georgia, serif"; size -= 1; } while (g.measureText(title).width > w - 40 && size > 14);
  g.fillText(title, w / 2, 410);
  let bs = 21; do { g.font = "italic " + bs + "px Georgia, serif"; bs -= 1; } while (g.measureText(bottom).width > w - 36 && bs > 11); g.fillText(bottom, w / 2, 448);
}
function plaque(parent, x, l1, l2) {
  const t = canvasTex(420, 150, (g, w, h) => { g.fillStyle = "#3d2a19"; g.fillRect(0, 0, w, h); g.strokeStyle = "#c99a4a"; g.lineWidth = 7; g.strokeRect(5, 5, w - 10, h - 10); g.fillStyle = "#f1cf83"; g.textAlign = "center"; g.textBaseline = "middle"; let s = 50; do { g.font = "bold " + s + "px Georgia, serif"; s -= 2; } while (g.measureText(l1).width > w - 30); g.fillText(l1, w / 2, 58); g.font = "italic 30px Georgia, serif"; g.fillStyle = "#e8d6ac"; g.fillText(l2, w / 2, 112); });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.35), std({ map: t, emissive: 0x2a1a08, emissiveIntensity: 0.35 })); m.position.set(x, 0.72, 1.715); parent.add(m); return m;
}
function hangSign(parent, x, w, h, draw, emissive) {
  const tex = canvasTex(Math.round(w * 380), Math.round(h * 380), draw);
  const grp = new THREE.Group(); grp.position.set(x, 2.8, 1.85); parent.add(grp);
  const b = new THREE.Mesh(new THREE.PlaneGeometry(w, h), std({ map: tex, side: THREE.DoubleSide, emissive, emissiveIntensity: 0.4 })); b.position.y = -0.35; grp.add(b);
  box(0.02, 0.18, 0.02, std({ color: 0x222222 }), -w * 0.35, -0.07, 0, grp); box(0.02, 0.18, 0.02, std({ color: 0x222222 }), w * 0.35, -0.07, 0, grp);
  return grp;
}
const swingers = [];
// shopkeeper art (conservative merchant), one texture shared by the three stalls
const merchantMat = new THREE.MeshBasicMaterial({ transparent: true, color: 0xffffff, fog: true });
const mImg = new Image();
mImg.onload = () => { const cv = document.createElement("canvas"); cv.width = mImg.width; cv.height = mImg.height; const g = cv.getContext("2d"); g.drawImage(mImg, 0, 0); g.globalCompositeOperation = "destination-in"; const lg = g.createLinearGradient(0, 0, cv.width, 0); lg.addColorStop(0, "rgba(0,0,0,0)"); lg.addColorStop(0.1, "rgba(0,0,0,1)"); lg.addColorStop(0.9, "rgba(0,0,0,1)"); lg.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = lg; g.fillRect(0, 0, cv.width, cv.height); const tg = g.createLinearGradient(0, 0, 0, cv.height); tg.addColorStop(0, "rgba(0,0,0,0)"); tg.addColorStop(0.05, "rgba(0,0,0,1)"); tg.addColorStop(1, "rgba(0,0,0,1)"); g.fillStyle = tg; g.fillRect(0, 0, cv.width, cv.height); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; merchantMat.map = t; merchantMat.needsUpdate = true; };
$("face").src = "assets/shopkeeper-portrait.webp";
$("merchantSrc").src = "assets/shopkeeper-figure.webp";
mImg.src = "assets/shopkeeper-figure.webp";
const ASPECT = {"potter": 0.5457, "blacksmith": 0.5033, "weaver": 0.3644, "storyloom": 0.4208};
let artLoaded = 0;
const basketMat = std({ color: 0x9a6a3a }), appleMat = std({ color: 0xb8322a, roughness: 0.5 }), breadMat = std({ color: 0xc8904a });
const emberMat = std({ color: 0xff7a2a, emissive: 0xff5a10, emissiveIntensity: 3.6 });
const candleMat = std({ color: 0xf3e6c4, emissive: 0xffb050, emissiveIntensity: 0.5 });
function buildStall(c) {
  const stall = new THREE.Group(); stall.position.set(c.x, 0, c.z); stall.rotation.y = c.rot; scene.add(stall); c.group = stall;
  // the cottage the stall belongs to, right behind it
  cottage(0, -3.95, 0, stall, { wall: c.wall, beam: c.beam, roof: c.roof, noDoor: true });
  for (const [x, z] of [[-2.2, 1.3], [2.2, 1.3], [-2.2, -1.3], [2.2, -1.3]]) box(0.2, 3.3, 0.2, darkWood, x, 1.65, z, stall);
  box(4.6, 1.0, 1.0, woodMat, 0, 0.5, 1.2, stall); box(4.8, 0.1, 1.2, darkWood, 0, 1.05, 1.2, stall);
  box(4.6, 2.4, 0.12, std({ color: 0x6b4a2c }), 0, 1.6, -1.35, stall);
  const awnTex = canvasTex(512, 128, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = c.awn[i % 2]; g.fillRect(i * w / 8, 0, w / 8, h); } noise(g, w, h, 800, ["#000", "#fff"], 0.08, 3); });
  const awn = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 3.4), std({ map: awnTex, side: THREE.DoubleSide }));
  awn.rotation.x = -Math.PI / 2 + 0.32; awn.position.set(0, 3.55, 0.1); awn.castShadow = true; stall.add(awn);
  for (let i = 0; i < 8; i++) { const fl = new THREE.Mesh(new THREE.PlaneGeometry(0.65, 0.3), std({ color: new THREE.Color(c.awn[i % 2]), side: THREE.DoubleSide })); fl.position.set(-2.275 + i * 0.65, 2.9, 1.75); stall.add(fl); }
  // lantern on the front-left post
  box(0.26, 0.32, 0.26, lampMat, -2.2, 3.0, 1.55, stall);
  const pl = new THREE.PointLight(0xffb060, 6, 9, 1.6); pl.position.set(0, 2.6, 1.2); stall.add(pl);
  // counter scenery (not for sale)
  if (c.id === "potter") {
    for (const bx of [-1.7, 1.6]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.32, 0.28, 14), basketMat); b.position.set(bx, 1.25, 1.25); stall.add(b); for (let i = 0; i < 6; i++) { const a = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), bx < 0 ? appleMat : breadMat); a.position.set(bx + Math.cos(i) * 0.2, 1.42, 1.25 + Math.sin(i) * 0.2); if (bx > 0) a.scale.set(1.5, 0.9, 1.1); stall.add(a); } }
    for (const cx of [-0.9, -0.7]) { const cd = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.22, 10), candleMat); cd.position.set(cx, 1.21, 1.45); stall.add(cd); }
  } else if (c.id === "blacksmith") {
    // anvil on a stump beside the stall, a glowing little forge on the other side, horseshoes on the counter
    box(0.5, 0.6, 0.5, darkWood, -2.85, 0.3, 1.6, stall); box(0.62, 0.22, 0.26, ironMat, -2.85, 0.71, 1.6, stall); box(0.3, 0.14, 0.2, ironMat, -2.85, 0.55, 1.6, stall);
    box(0.8, 0.7, 0.8, std({ color: 0x6d6158 }), 2.95, 0.35, 0.6, stall); box(0.5, 0.06, 0.5, emberMat, 2.95, 0.72, 0.6, stall);
    const fl = new THREE.PointLight(0xff7a30, 3, 4, 2); fl.position.set(2.95, 1.1, 0.6); stall.add(fl);
    for (let i = 0; i < 3; i++) { const hs = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 6, 14, Math.PI * 1.3), ironMat); hs.rotation.set(-Math.PI / 2, 0, Math.PI * 0.85); hs.position.set(-1.85 + i * 0.3, 1.13, 1.3); stall.add(hs); }
    for (const cx of [1.45, 1.75]) { const cd = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.36, 8), ironMat); cd.position.set(cx, 1.28, 1.35); stall.add(cd); }
  } else if (c.id === "weaver") {
    // bolts of cloth on the counter and a small loom frame beside the stall
    const cloth = [0x8a3a2a, 0x3f5a7a, 0xc9a24a, 0x6f7d3d];
    cloth.forEach((col, i) => { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.62, 12), std({ color: col })); b.rotation.z = Math.PI / 2; b.position.set(i < 2 ? -1.75 : 1.55, 1.2 + (i % 2) * 0.19, 1.3 - (i % 2) * 0.05); stall.add(b); });
    const lf = new THREE.Group(); lf.position.set(-2.95, 0, 1.2); lf.rotation.y = 0.5; stall.add(lf);
    for (const lx of [-0.4, 0.4]) box(0.07, 1.3, 0.07, darkWood, lx, 0.65, 0, lf);
    box(0.9, 0.07, 0.07, darkWood, 0, 1.28, 0, lf); box(0.9, 0.07, 0.07, darkWood, 0, 0.45, 0, lf);
    box(0.74, 0.7, 0.02, std({ color: 0xb8553a }), 0, 0.86, 0, lf);
  }

  if (c.id === "storyloom") {
    // book counter: walnut risers, clothbound books, a brass lantern and a side shelf (scenery only, nothing for sale)
    const walnut = std({ color: 0x5a3820, roughness: 0.7 }), velvet = std({ color: 0x6e1e2a, roughness: 1 }), brass = std({ color: 0xc9a24a, metalness: 0.75, roughness: 0.35 });
    const covers = [0x6e1e2a, 0x3e2414, 0x2f4a38, 0x7a5533, 0x4a2622, 0x8a3a2a];
    const pageMat = std({ color: 0xf4e7c8, roughness: 0.95 });
    const book = (parent, x, y, z, k, s = 1) => {
      const cover = std({ color: covers[Math.abs(k) % covers.length], roughness: 0.8 });
      const upright = Math.abs(k) % 2 === 0;
      const bw = (upright ? 0.05 : 0.14) * s, bh = (upright ? 0.17 : 0.035) * s, bd = (upright ? 0.12 : 0.095) * s;
      const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), cover);
      m.position.set(x, y + bh / 2, z); m.rotation.y = ((Math.abs(k) % 5) - 2) * 0.2; parent.add(m);
      const pg = new THREE.Mesh(new THREE.BoxGeometry(Math.max(bw * 0.55, 0.012), Math.max(bh * 0.72, 0.012), Math.max(bd * 0.55, 0.012)), pageMat);
      pg.position.copy(m.position); pg.position.y += upright ? 0 : bh * 0.15; pg.rotation.y = m.rotation.y; parent.add(pg);
    };
    for (const [rx, side] of [[-1.72, -1], [1.62, 1]]) {
      box(0.62, 0.08, 0.42, walnut, rx, 1.14, 1.3, stall); box(0.6, 0.02, 0.4, velvet, rx, 1.19, 1.3, stall);
      box(0.4, 0.14, 0.22, walnut, rx, 1.27, 1.2, stall); box(0.38, 0.02, 0.2, velvet, rx, 1.35, 1.2, stall);
      book(stall, rx - 0.18, 1.2, 1.42, side + 2); book(stall, rx + 0.18, 1.2, 1.42, side + 4); book(stall, rx, 1.36, 1.2, side + 3, 1.15);
    }
    // brass lantern frame around the post lantern
    for (const [dx, dz] of [[-0.15, -0.15], [0.15, -0.15], [-0.15, 0.15], [0.15, 0.15]]) box(0.03, 0.4, 0.03, brass, -2.2 + dx, 3.0, 1.55 + dz, stall);
    box(0.36, 0.05, 0.36, brass, -2.2, 3.2, 1.55, stall); box(0.36, 0.04, 0.36, brass, -2.2, 2.82, 1.55, stall);
    // side shelf of books beside the stall
    const cs = new THREE.Group(); cs.position.set(2.95, 0, 0.7); cs.rotation.y = -0.45; stall.add(cs);
    box(0.08, 1.6, 0.34, walnut, -0.42, 0.8, 0, cs); box(0.08, 1.6, 0.34, walnut, 0.42, 0.8, 0, cs); box(0.92, 1.6, 0.04, velvet, 0, 0.8, -0.16, cs); box(0.96, 0.06, 0.38, walnut, 0, 1.62, 0, cs);
    for (let k = 0; k < 3; k++) { const y = 0.3 + k * 0.48; box(0.84, 0.04, 0.32, walnut, 0, y, 0, cs); for (let j = 0; j < 3; j++) book(cs, -0.26 + j * 0.26, y + 0.02, 0.02, k * 3 + j); }
 
  }
  // sample "recent work" cards on the back board (clearly labelled samples)
  c.data.items.forEach((it, i) => {
    const cv = document.createElement("canvas"); cv.width = 360; cv.height = 470; const g = cv.getContext("2d");
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    drawCard(g, 360, 470, null, it.title, c.data.cardTop, c.data.cardBottom); tex.needsUpdate = true;
    const im = new Image(); im.onload = () => { drawCard(g, 360, 470, im, it.title, c.data.cardTop, c.data.cardBottom); tex.needsUpdate = true; }; im.src = it.src;
    const [x, y] = (c.cards || [[-1.84, 2.04], [-1.26, 2.04], [1.72, 2.04]])[i];
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.73), std({ map: tex, roughness: 1 })); m.position.set(x, y, -1.27); stall.add(m);
  });
  // OPEN sign (right) and the stall's name sign (left), both hanging from the awning
  swingers.push(hangSign(stall, 1.32, 0.74, 0.35, (g, w, h) => { g.fillStyle = "#3d2a19"; g.fillRect(0, 0, w, h); g.strokeStyle = "#c99a4a"; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12); g.fillStyle = "#cfe3a0"; g.font = "bold 84px Georgia, serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("OPEN", w / 2, h / 2 + 4); }, 0x2a3a10));
  if (c.id === "storyloom") swingers.push(hangSign(stall, -1.12, 1.06, 0.46, (g, w, h) => { g.fillStyle = "#3a1a1e"; g.fillRect(0, 0, w, h); g.strokeStyle = "#d4ab52"; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12); g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#e8d6ac"; g.font = "italic 28px Georgia, serif"; g.fillText("Cottage " + c.n, w / 2, 36); g.fillStyle = "#ffdc8c"; let s = 64; do { g.font = "bold " + s + "px Georgia, serif"; s -= 2; } while (g.measureText(c.name).width > w - 34); g.fillText(c.name, w / 2, 92); g.fillStyle = "#f1cf83"; g.font = "italic bold 30px Georgia, serif"; g.fillText("A family's story", w / 2, 144); }, 0x2a1008));
  else swingers.push(hangSign(stall, -1.2, 0.92, 0.37, (g, w, h) => { g.fillStyle = "#3d2a19"; g.fillRect(0, 0, w, h); g.strokeStyle = "#c99a4a"; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12); g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#e8d6ac"; g.font = "italic 30px Georgia, serif"; g.fillText("Cottage " + c.n, w / 2, 40); g.fillStyle = "#ffdc8c"; let s = 70; do { g.font = "bold " + s + "px Georgia, serif"; s -= 2; } while (g.measureText(c.name).width > w - 36); g.fillText(c.name, w / 2, 108); }, 0x2a1a08));
  // big name board on the cottage gable so the stall reads from up the lane
  const gt = canvasTex(640, 170, (g, w, h) => { g.fillStyle = "#3d2a19"; g.fillRect(0, 0, w, h); g.strokeStyle = "#c99a4a"; g.lineWidth = 10; g.strokeRect(8, 8, w - 16, h - 16); g.fillStyle = "#ffdc8c"; g.textAlign = "center"; g.textBaseline = "middle"; const gn = c.name.replace("The ", ""); let gs = 96; do { g.font = "bold " + gs + "px Georgia, serif"; gs -= 2; } while (g.measureText(gn).width > w - 50); g.fillText(gn, w / 2, h / 2 + 6); });
  const gb = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.62), std({ map: gt, emissive: 0xffffff, emissiveMap: gt, emissiveIntensity: 0.35 })); gb.position.set(0, 4.45, -1.42); stall.add(gb); c.gable = gb;
  // shopkeeper standee (billboard) and the artisan's own avatar beside her
  c.keeper = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 2.71), merchantMat); c.keeper.position.set(c.keeperX, 1.3, 0.15); stall.add(c.keeper);
  const H = c.artisanH, W = H * ASPECT[c.id];
  const am = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.04, color: c.tint, fog: true });
  c.artisan = new THREE.Mesh(new THREE.PlaneGeometry(W, H), am); c.artisan.geometry.translate(0, H / 2, 0); c.artisan.position.set(c.artisanX, 0.12, 0.12); stall.add(c.artisan);
  const ai = new Image(); ai.onload = () => { const t = new THREE.Texture(ai); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; am.map = t; am.needsUpdate = true; artLoaded++; if (window.__bw) window.__bw.artisansLoaded = artLoaded; }; ai.src = c.data.artisanSrc;
  plaque(stall, c.keeperX, "Shopkeeper", "minding the stall");
  plaque(stall, c.artisanX + 0.2, c.plaqueName || c.name, c.plaqueSub || "sample avatar");
}
COTTAGES.forEach(buildStall);
// world-space helpers for billboarding
const _v = new THREE.Vector3();
function worldPos(obj) { obj.getWorldPosition(_v); return { x: _v.x, z: _v.z }; }

// ---------- visitor ----------
const AT = Q.get("at"); // proof hooks: gate | lane | potter | blacksmith | weaver | storyloom
const LANE_VIEW = { x: 2.4, z: -3.0, yaw: 0.2 };
const st = Object.assign({}, GATE);
if (AT === "lane") Object.assign(st, LANE_VIEW);
const atIdx = { potter: 1, blacksmith: 2, weaver: 3, storyloom: 4 }[AT];
if (atIdx) Object.assign(st, STOPS[atIdx]);
const WALK_FROM_GATE = !AT;
const CHAT_AT = Q.get("chat") === "1"; // proof hook: ?at=storyloom&chat=1 opens the conversation drawer on arrival
const input = { f: 0, b: 0, l: 0, r: 0 };
const keymap = { ArrowUp: "f", KeyW: "f", ArrowDown: "b", KeyS: "b", ArrowLeft: "l", KeyA: "l", ArrowRight: "r", KeyD: "r" };
const inChat = (e) => !!(e.target && e.target.closest && e.target.closest("#chat"));
addEventListener("keydown", (e) => { if (inChat(e)) return; const k = keymap[e.code]; if (k) { input[k] = 1; e.preventDefault(); firstInteract(); takeOver(); } });
addEventListener("keyup", (e) => { const k = keymap[e.code]; if (k) input[k] = 0; });
document.querySelectorAll("[data-k]").forEach((btn) => {
  const k = btn.dataset.k;
  const on = (e) => { e.preventDefault(); input[k] = 1; btn.classList.add("down"); firstInteract(); takeOver(); try { btn.setPointerCapture(e.pointerId); } catch (_) {} };
  const off = () => { input[k] = 0; btn.classList.remove("down"); };
  btn.addEventListener("pointerdown", on); btn.addEventListener("pointerup", off); btn.addEventListener("pointercancel", off); btn.addEventListener("lostpointercapture", off);
  btn.addEventListener("contextmenu", (e) => e.preventDefault());
});
let drag = null;
$("c").addEventListener("pointerdown", (e) => { drag = { x: e.clientX, yaw: st.yaw }; firstInteract(); });
addEventListener("pointermove", (e) => { if (drag) { if (mode !== "free") { if (Math.abs(e.clientX - drag.x) < 10) return; takeOver(); drag.yaw = st.yaw - (e.clientX - drag.x) * 0.005; } st.yaw = drag.yaw + (e.clientX - drag.x) * 0.005; } });
addEventListener("pointerup", () => (drag = null));

// ---------- ANIMATED WALK (gate -> Potter -> Blacksmith -> Weaver -> Story Loom) ----------
// mode: "hold" (at the gate) -> "walk" (legs and pauses) -> "free"; "glide" = a quick jump to a chosen stop
let mode = WALK_FROM_GATE ? "hold" : "free";
const WALK = { hold: 8, tapHold: 2.5, pause: 3.2 };
const LEGS = [{ a: 0, b: 1, T: 10.5 }, { a: 1, b: 2, T: 8 }, { a: 2, b: 3, T: 8 }, { a: 3, b: 4, T: 8.5 }];
LEGS.forEach((L) => { const A = STOPS[L.a], B = STOPS[L.b]; L.len = Math.hypot(B.x - A.x, B.z - A.z); L.travel = Math.atan2(-(B.x - A.x), -(B.z - A.z)); });
const PLAN = []; let tacc = 0; // timeline of {kind, t0, t1, leg|stop}
LEGS.forEach((L, i) => { PLAN.push({ kind: "leg", L, t0: tacc, t1: tacc + L.T }); tacc += L.T; if (i < LEGS.length - 1) { PLAN.push({ kind: "pause", stop: L.b, t0: tacc, t1: tacc + WALK.pause }); tacc += WALK.pause; } });
const WALK_TOTAL = tacc;
const reduced = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
let wclock = 0, startAt = reduced ? Infinity : WALK.hold, walkBob = 0, lastPos = null;
function easeDist(u, L, T, ta = 1.8, td = 3) { const v = L / (T - ta / 2 - td / 2); if (u <= 0) return 0; if (u < ta) return v * u * u / (2 * ta); if (u < T - td) return v * ta / 2 + v * (u - ta); const w = Math.max(0, T - u); return L - v * w * w / (2 * td); }
const sstep = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
function angLerp(a, b, t) { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * t; }
function legPose(A, B, travel, f) { // f = fraction of the distance covered (0..1)
  let yaw = travel;
  if (f < 0.25) yaw = angLerp(A.yaw, travel, sstep(f / 0.25));
  if (f > 0.55) yaw = angLerp(travel, B.yaw, sstep((f - 0.55) / 0.45));
  return { x: A.x + (B.x - A.x) * f, z: A.z + (B.z - A.z) * f, yaw };
}
let glide = null, curStop = atIdx || 0;
function goTo(i) {
  i = Math.max(0, Math.min(STOPS.length - 1, i)); firstInteract();
  if (mode === "hold" || mode === "walk") takeOver(true);
  const A = { x: st.x, z: st.z, yaw: st.yaw }, B = STOPS[i], len = Math.hypot(B.x - A.x, B.z - A.z);
  glide = { A, B, len, travel: len > 0.5 ? Math.atan2(-(B.x - A.x), -(B.z - A.z)) : B.yaw, T: Math.max(1.2, Math.min(3.4, len / 6)), t: 0, i };
  mode = "glide"; curStop = i; markChips(i); $("stop").classList.add("gone");
}
function markChips(i) { document.querySelectorAll("#jump [data-go]").forEach((b) => b.classList.toggle("on", +b.dataset.go === i)); }
document.querySelectorAll("#jump [data-go]").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); if (CHAT.open) closeChat(); goTo(+b.dataset.go); }));
$("jPrev").addEventListener("click", (e) => { e.stopPropagation(); goTo(nearestStop() - 1); });
$("jNext").addEventListener("click", (e) => { e.stopPropagation(); goTo(nearestStop() + 1); });
function nearestStop() { let bi = 0, bd = 1e9; STOPS.forEach((s, i) => { const d = Math.hypot(s.x - st.x, s.z - st.z); if (d < bd) { bd = d; bi = i; } }); return bd < 3 ? bi : (curStop || 0); }
markChips(curStop);
function takeOver(silent) {
  if (mode === "free" || mode === "glide") return;
  mode = "free"; window.__bw.tookOver = true;
  $("own").hidden = true; $("begin").classList.add("gone"); $("begin").hidden = true; $("stop").classList.add("gone");
  if (!silent) { $("hint").classList.remove("gone"); setTimeout(() => $("hint").classList.add("gone"), 6000); }
}
function beginWalkNow() { firstInteract(); window.__bw.tapped = true; $("beginBtn").textContent = "Starting the walk…"; $("beginBtn").disabled = true; startAt = Math.min(startAt, wclock + WALK.tapHold); }
$("beginBtn").addEventListener("click", (e) => { e.stopPropagation(); beginWalkNow(); });
$("own").addEventListener("click", (e) => { e.stopPropagation(); firstInteract(); takeOver(); });
if (!WALK_FROM_GATE) { $("own").hidden = true; $("begin").hidden = true; }
if (reduced) $("beginNote").textContent = "Tap to start the walk, or use the arrows and the cottage buttons to walk yourself.";

// ---------- shopkeeper bot (same greeting at each stall; per-stall talk lines) ----------
const audio = $("greetAudio");
audio.preload = "none";
audio.src = "assets/greeting.mp3";
let audioUnlocked = false, talkIdx = 0, greetedAt = -1, dlgStall = null;
const GREETING = "Welcome to my stall at Bramblewycke. The artisan is here with me today, just visiting. Come see the work.";
const LINES = {
  potter: ["That's the potter beside me, just hanging out at the stall today. The jug, basket and spoons on the board are samples, set out to show how the work will look."],
  blacksmith: ["That's the blacksmith beside me, soot and all, just hanging out at the stall today. The hook, candlestick and hinge on the board are samples, set out to show how forged work will look."],
  weaver: ["That's the weaver beside me, just hanging out at the stall today. The runner, shawl and little tapestry on the board are samples, set out to show how woven work will look."],
  storyloom: [
    "That's Jeff beside me, the founding villager. Story Loom is his cottage. He makes a custom storybook for a family and keeps writing it for the whole of a child's growing up.",
    "The Adventures of Ollie and Andy, The Year You Arrived, and Grandmother's Table on the board are samples, set out to show the kind of pages a family book holds.",
    "One book to a family. You start it when the child is small, and you keep going until they're grown and can read it back.",
    "Nothing is for sale in this first version, so today we look and talk. Jeff will gladly tell you how a family begins.",
  ],
};
const COMMON = ["Nothing is for sale here yet. This first version is for looking, visiting, and meeting the work.", "When the artisan is away, I keep the stall; when they come by, you'll find them right here with me.", "Take your time. The lane's always open, and there are four cottages to visit."];
function firstInteract() {
  if (audioUnlocked) return;
  audio.muted = true; const p = audio.play();
  const done = () => { audio.pause(); audio.currentTime = 0; audio.muted = false; audioUnlocked = true; };
  if (p && p.then) p.then(done).catch(() => { audio.muted = false; }); else done();
}
function fillDialog(c) {
  if (dlgStall === c) return; dlgStall = c; talkIdx = 0;
  $("whoSub").textContent = "● Open · " + c.who + " is here with me today";
  $("withImg").src = c.data.faceSrc;
  $("withImg").alt = c.avatarAlt || ((c.withName || c.name) + ", sample avatar");
  $("withName").textContent = c.withName || c.name;
  $("withWhat").textContent = c.data.what;
  if ($("withNote")) $("withNote").textContent = c.withNote || "sample avatar · no real villager yet";
  var badge = $("foundingBadge");
  var loom = $("loomLink");
  if (badge) badge.hidden = c.id !== "storyloom";
  if (loom) loom.hidden = c.id !== "storyloom";
  $("workStrip").innerHTML = c.data.items.map(function (it) {
    var alt = String(it.alt || it.title).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
    var title = String(it.title).replace(/&/g, "&amp;").replace(/</g, "&lt;");
    var label = String(c.data.label).replace(/&/g, "&amp;").replace(/</g, "&lt;");
    return '<div><img alt="' + alt + '" width="' + (it.w || 480) + '" height="' + (it.h || 640) + '" src="' + it.src + '"><i>' + label + '</i><b>' + title + '</b></div>';
  }).join("");
  $("workNote").textContent = c.data.note;
}
function say(text, withVoice) { $("say").textContent = text; $("dlg").classList.add("show"); $("hear").hidden = !withVoice; }
function playGreeting() {
  audio.currentTime = 0; audio.muted = false; const p = audio.play(); $("hear").textContent = "🔊 Playing…";
  const ok = () => { window.__bw.audioPlayed = true; }; const fail = () => { $("hear").textContent = "▶ Tap to hear the greeting"; $("hear").classList.add("pulse"); window.__bw.audioBlocked = true; };
  if (p && p.then) p.then(ok).catch(fail); else ok();
}
audio.addEventListener("ended", () => { $("hear").textContent = "▶ Hear greeting again"; $("hear").classList.remove("pulse"); });
$("hear").addEventListener("click", (e) => { e.stopPropagation(); audioUnlocked = true; playGreeting(); });
$("talk").addEventListener("click", (e) => { e.stopPropagation(); firstInteract(); openChat(near.c || COTTAGES[0]); });
$("startChat").addEventListener("click", (e) => { e.stopPropagation(); firstInteract(); openChat(dlgStall || near.c || COTTAGES[0]); });
$("close").addEventListener("click", (e) => { e.stopPropagation(); $("dlg").classList.remove("show"); });
function greet(c) { if (CHAT.open) { greetedAt = c.n; return; } greetedAt = c.n; window.__bw.greeted = true; window.__bw.greetedStall = c.id; fillDialog(c); say(GREETING, true); playGreeting(); }

// ---------- CONVERSATION DRAWER: real back-and-forth at every stall, Shopkeeper or Artisan/Merchant ----------
// Local engine by default (works on any static host, no keys). Optional live backend later:
//   window.BRAMBLEWYCKE_CHAT_ENDPOINT = "https://.../chat";  // POST JSON {village, stall, stallName, speaker, speakerName, message, history, localReply}
//   -> responds {"reply": "..."}; any failure or timeout falls back to the local reply, so the UI never breaks.
const CHAT = { open: false, stall: null, who: "keeper", sessions: {}, logs: {}, shared: BWChat.shared(), pending: null, sent: 0 };
const FACE_KEEPER = $("face").src;
const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
function chatSess(c, who) { const k = c.id + ":" + who; return CHAT.sessions[k] || (CHAT.sessions[k] = BWChat.create(c.id, who, CHAT.shared)); }
function spk(c, who) { return who === "keeper" ? { name: "The Shopkeeper", short: "The Shopkeeper", role: "minding the stall", face: FACE_KEEPER } : { name: c.withName || c.name, short: c.chatShort || c.name, role: c.chatRole || (c.craft + " · sample avatar"), face: c.data.faceSrc }; }
function renderToggle(c) {
  $("chatWho").innerHTML = ["keeper", "artisan"].map((w) => { const s = spk(c, w); return '<button type="button" role="tab" data-who="' + w + '" aria-selected="' + (CHAT.who === w) + '" class="' + (CHAT.who === w ? "on" : "") + '"><img alt="" src="' + s.face + '"><span><b>' + esc(s.short) + '</b><small>' + esc(s.role) + '</small></span></button>'; }).join("");
  $("chatWho").querySelectorAll("button").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); setSpeaker(b.dataset.who); }));
  $("chatInput").placeholder = "Ask " + (CHAT.who === "keeper" ? "the shopkeeper" : (c.askWho || c.who)) + " anything…";
}
function msgHtml(c, m) {
  if (m.from === "you") return '<div class="m you"><p>' + esc(m.text) + '</p></div>';
  const s = spk(c, m.from); return '<div class="m them"><img alt="" src="' + s.face + '"><div><i>' + esc(s.name) + '</i><p>' + esc(m.text) + '</p></div></div>';
}
function renderLog(c) {
  const log = CHAT.logs[c.id] || [];
  $("chatLog").innerHTML = log.map((m) => msgHtml(c, m)).join("") + (CHAT.pending && CHAT.pending.stall === c ? '<div class="m them typing"><img alt="" src="' + spk(c, CHAT.pending.who).face + '"><div><i>' + esc(spk(c, CHAT.pending.who).name) + '</i><p><span></span><span></span><span></span></p></div></div>' : "");
  $("chatLog").scrollTop = $("chatLog").scrollHeight;
}
function renderChips(c) {
  const chips = CHAT.pending ? [] : chatSess(c, CHAT.who).chips();
  $("chatChips").innerHTML = chips.map((ch, i) => '<button type="button" data-i="' + i + '">' + esc(ch.label) + '</button>').join("");
  $("chatChips").querySelectorAll("button").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); sendChat(chips[+b.dataset.i].ask); }));
  $("chatChips").scrollLeft = 0; $("chatLog").scrollTop = $("chatLog").scrollHeight;
}
function push(c, m) { (CHAT.logs[c.id] = CHAT.logs[c.id] || []).push(m); }
function queueReply(c, who, text, local, delay) {
  CHAT.pending = { stall: c, who, at: wclock + delay, local, remote: undefined, waiting: false, text };
  const ep = window.BRAMBLEWYCKE_CHAT_ENDPOINT;
  if (ep && text) {
    const p = CHAT.pending; p.waiting = true;
    const ctl = typeof AbortController !== "undefined" ? new AbortController() : null; const to = setTimeout(() => ctl && ctl.abort(), 9000);
    const history = (CHAT.logs[c.id] || []).slice(-12).map((m) => ({ role: m.from === "you" ? "visitor" : m.from, text: m.text }));
    fetch(ep, { method: "POST", headers: { "Content-Type": "application/json" }, signal: ctl ? ctl.signal : undefined,
      body: JSON.stringify({ village: "Bramblewycke", stall: c.id, stallName: c.name, speaker: who, speakerName: spk(c, who).name, message: text, history, localReply: local, samplePreview: true }) })
      .then((r) => (r.ok ? r.json() : null)).then((j) => { p.remote = j && typeof j.reply === "string" && j.reply.trim() ? j.reply.trim() : null; })
      .catch(() => { p.remote = null; }).finally(() => { clearTimeout(to); p.waiting = false; });
  }
  renderLog(c); renderChips(c);
}
function deliverPending() {
  const p = CHAT.pending; if (!p || p.waiting || wclock < p.at) return;
  CHAT.pending = null; push(p.stall, { from: p.who, text: p.remote || p.local }); window.__bw.chatReplies = (window.__bw.chatReplies || 0) + 1; window.__bw.lastSource = p.remote ? "endpoint" : "local";
  if (CHAT.open && CHAT.stall === p.stall) { renderLog(p.stall); renderChips(p.stall); }
}
function openChat(c) {
  CHAT.open = true; CHAT.stall = c; greetedAt = c.n; window.__bw.chatOpen = c.id;
  $("dlg").classList.remove("show"); document.body.classList.add("chatting"); $("chat").classList.add("show");
  $("chatTitle").textContent = (c.n ? "Cottage " + c.n + " · " : "") + c.name; $("chatSub").textContent = c.chatSub || "Sample preview · nothing for sale yet";
  if (!CHAT.logs[c.id]) { CHAT.who = "keeper"; push(c, { from: "keeper", text: chatSess(c, "keeper").opener().text }); }
  else if (CHAT.pending && CHAT.pending.stall !== c) CHAT.pending = null;
  const last = [...CHAT.logs[c.id]].reverse().find((m) => m.from !== "you"); if (last) CHAT.who = last.from;
  renderToggle(c); renderLog(c); renderChips(c);
}
function closeChat() { CHAT.open = false; window.__bw.chatOpen = null; $("chat").classList.remove("show"); document.body.classList.remove("chatting"); $("chatInput").blur(); }
function setSpeaker(who) {
  const c = CHAT.stall; if (!c || CHAT.who === who) return; CHAT.who = who; renderToggle(c);
  const s = chatSess(c, who);
  if (!s.opened) { const o = s.opener().text; queueReply(c, who, "", o, 0.7); } else renderChips(c);
}
function sendChat(text) {
  const c = CHAT.stall; text = String(text || "").trim(); if (!c || !text || CHAT.pending) return;
  CHAT.sent++; push(c, { from: "you", text }); $("chatInput").value = "";
  const who = CHAT.who, s = chatSess(c, who);
  if (!s.opened) s.opener();
  const r = s.reply(text).text;
  queueReply(c, who, text, r, 0.6 + Math.min(1.1, r.length / 260));
}
$("chatSend").addEventListener("click", (e) => { e.stopPropagation(); sendChat($("chatInput").value); });
$("chatInput").addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); sendChat($("chatInput").value); } });
$("chatClose").addEventListener("click", (e) => { e.stopPropagation(); closeChat(); });
["pointerdown", "touchstart", "wheel"].forEach((ev) => $("chat").addEventListener(ev, (e) => e.stopPropagation(), { passive: true }));
if (window.visualViewport) { const vv = window.visualViewport; const fit = () => { const kb = Math.max(0, innerHeight - vv.height - vv.offsetTop); document.documentElement.style.setProperty("--kb", kb + "px"); }; vv.addEventListener("resize", fit); vv.addEventListener("scroll", fit); }

window.__bw = { st, get mode() { return mode; }, resume: resumeLane, tapped: false, tookOver: false, walkArrived: false, greeted: false, greetedStall: null, audioPlayed: false, audioBlocked: false, signLines: SIGN_LINES, signName: SIGN_NAME, chatOpen: null, chatReplies: 0, chat: { open: (id) => openChat(COTTAGES.find((c) => c.id === id)), close: () => closeChat(), send: (t) => sendChat(t), speaker: (w) => setSpeaker(w), log: (id) => (CHAT.logs[id] || []).slice(), get pending() { return !!CHAT.pending; } }, artisansLoaded: 0, pauseAt: null, walkTotal: WALK_TOTAL, goTo, stops: STOPS };

// ---------- loop ----------
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h;
  camera.fov = w / h < 0.8 ? 78 : w / h < 1.2 ? 68 : 60;
  camera.updateProjectionMatrix();
  if (cinema) cinema.resize(renderer.domElement.width, renderer.domElement.height);
}
addEventListener("resize", resize); resize();
const clock = new THREE.Clock(); let bob = 0, hintGone = false;
const near = { c: null, d: 99, f: 0 };
function inGap(z, side) { return side < 0 ? ((z < -9.8 && z > -17.6) || (z < -35.8 && z > -43.6)) : (z < -22.6 && z > -32.2); }
let laneRunning = true;
const fpsSamp = [];
function resumeLane() {
  if (!document.documentElement.classList.contains("show-lane")) return;
  if (laneRunning) return;
  laneRunning = true;
  clock.getDelta();
  requestAnimationFrame(tick);
}
function tick() {
  if (!document.documentElement.classList.contains("show-lane")) { laneRunning = false; return; }
  const rawDt = clock.getDelta(), dt = Math.min(rawDt, 0.05), t = clock.elapsedTime;
  wclock += Math.min(rawDt, 0.5);
  let bobY = 0;
  if (mode === "hold" && wclock >= startAt) { mode = "walk"; $("begin").classList.add("gone"); setTimeout(() => { $("begin").hidden = true; }, 800); window.__bw.walkStartedAt = wclock; }
  if (mode === "walk") {
    const u = wclock - startAt; const seg = PLAN.find((p) => u < p.t1) || PLAN[PLAN.length - 1];
    let pose;
    if (seg.kind === "leg") { const L = seg.L, s = easeDist(Math.min(u - seg.t0, L.T), L.len, L.T); pose = legPose(STOPS[L.a], STOPS[L.b], L.travel, s / L.len); $("stop").classList.add("gone"); if (curStop !== L.a) { curStop = L.a; markChips(curStop); } }
    else { pose = Object.assign({}, STOPS[seg.stop]); if (curStop !== seg.stop) { curStop = seg.stop; markChips(curStop); window.__bw.pauseAt = seg.stop; } const c = COTTAGES[seg.stop - 1]; $("stop").innerHTML = "<small>Cottage " + c.n + " of 4</small>" + c.name; $("stop").classList.remove("gone"); }
    if (lastPos) { const ds = Math.hypot(pose.x - lastPos.x, pose.z - lastPos.z); walkBob += ds * 8.1; const sp = ds / Math.max(rawDt, 0.001); bobY = Math.sin(walkBob) * 0.05 * Math.min(1, sp / 0.9); }
    lastPos = pose; st.x = pose.x; st.z = pose.z; st.yaw = pose.yaw;
    if (u >= WALK_TOTAL) { mode = "free"; Object.assign(st, STOPS[4]); curStop = 4; markChips(4); $("own").hidden = true; window.__bw.walkArrived = true; window.__bw.walkEndedAt = wclock; }
  } else if (mode === "glide") {
    glide.t += dt; const s = easeDist(Math.min(glide.t, glide.T), glide.len, glide.T, glide.T * 0.3, glide.T * 0.4);
    const f = glide.len > 0.01 ? s / glide.len : Math.min(1, glide.t / glide.T);
    const p = glide.len > 0.5 ? legPose(glide.A, glide.B, glide.travel, f) : { x: glide.B.x, z: glide.B.z, yaw: angLerp(glide.A.yaw, glide.B.yaw, sstep(glide.t / glide.T)) };
    st.x = p.x; st.z = p.z; st.yaw = p.yaw; bobY = Math.sin(glide.t * 9) * 0.03 * (1 - Math.abs(2 * f - 1));
    if (glide.t >= glide.T) { Object.assign(st, glide.B); mode = "free"; window.__bw.glideDone = glide.i; glide = null; }
  } else {
    st.yaw += (input.l - input.r) * 1.5 * dt;
    const mv = (input.f - input.b) * 4.2 * dt;
    st.x -= Math.sin(st.yaw) * mv; st.z -= Math.cos(st.yaw) * mv;
    const lim = inGap(st.z, -1) ? [-4.6, 2.6] : inGap(st.z, 1) ? [-2.6, 4.6] : [-2.6, 2.6];
    st.x = Math.max(lim[0], Math.min(lim[1], st.x)); st.z = Math.max(-47.2, Math.min(11, st.z));
    if (mv) { bob += dt * 9; if (!hintGone) { hintGone = true; $("hint").classList.add("gone"); } bobY = Math.sin(bob) * 0.035; }
  }
  // nearest stall the visitor is facing
  near.c = null; near.d = 99; near.f = 0;
  const lx = -Math.sin(st.yaw), lz = -Math.cos(st.yaw);
  for (const c of COTTAGES) { const dx = c.x - st.x, dz = c.z - st.z, d = Math.hypot(dx, dz), f = (dx * lx + dz * lz) / Math.max(d, 0.001); if (f > 0.6 && d < near.d) { near.c = c; near.d = d; near.f = f; } }
  camera.position.set(st.x, 1.65 + bobY, st.z);
  const nearK = near.c ? Math.max(0, Math.min(1, (15 - near.d) / 8.5)) * sstep((near.f - 0.8) / 0.18) : 0;
  camera.rotation.set(0.02 - nearK * (camera.aspect < 0.8 ? 0.24 : 0.06), st.yaw, 0, "YXZ");
  for (const c of COTTAGES) {
    const kp = worldPos(c.keeper); c.keeper.rotation.y = Math.atan2(st.x - kp.x, st.z - kp.z) - c.rot;
    const ap = worldPos(c.artisan); c.artisan.rotation.y = Math.atan2(st.x - ap.x, st.z - ap.z) - c.rot;
    c.artisan.scale.y = 1 + Math.sin(t * 1.3 + c.n * 1.7) * 0.007; c.artisan.rotation.z = Math.sin(t * 0.7 + c.n) * 0.012;
    c.keeper.scale.y = 1 + Math.sin(t * 1.6 + c.n) * 0.006;
    c.gable.visible = Math.hypot(c.x - st.x, c.z - st.z) > 8.6; // the gable name board reads from up the lane; hidden up close so it does not peek under the top bar
  }
  swingers.forEach((s, i) => (s.rotation.x = Math.sin(t * 1.3 + i * 0.8) * 0.06));
  const at = near.c && near.d < 8.2;
  deliverPending();
  if (CHAT.open && CHAT.stall && Math.hypot(CHAT.stall.x - st.x, CHAT.stall.z - st.z) > 11) closeChat();
  $("talk").hidden = !at || mode !== "free" || CHAT.open;
  if (near.c && near.d < 10.5) { const c = near.c; $("craft").innerHTML = "<i>" + (c.data.lineLabel || (c.name + " · " + c.data.label)) + "</i>" + c.data.craftLine; $("craft").classList.add("show"); } else $("craft").classList.remove("show");
  if (at && mode === "free" && greetedAt !== near.c.n) greet(near.c);
  if (CHAT_AT && at && mode === "free" && !CHAT.open && !window.__bw.chatAuto) { window.__bw.chatAuto = true; openChat(near.c); }
  if (greetedAt > 0) { const g = COTTAGES[greetedAt - 1]; if (Math.hypot(g.x - st.x, g.z - st.z) > 11) { greetedAt = -1; $("dlg").classList.remove("show"); } }
  if (at) { $("stHead").innerHTML = near.c.stallLabel + ": <b>Open</b>"; $("stSub").textContent = "Shopkeeper + " + near.c.who.replace("the ", "") + " here"; }
  else { $("stHead").innerHTML = "Lane: <b>4 stalls open</b>"; $("stSub").textContent = "Potter · Smith · Weaver · Story Loom"; }
  let next = COTTAGES.find((c) => c.z < st.z - 4) || COTTAGES[3];
  $("dist").textContent = at ? "At the " + near.c.stallLabel : (mode === "walk" ? "Walking · " : "") + Math.max(1, Math.round(Math.hypot(next.x - st.x, next.z - st.z) - 6.5)) + " m to " + (next.id === "storyloom" ? "Story Loom" : next.who);
  const breath = Math.sin(t * 0.55) * 0.012;
  camera.position.y += breath;
  if (sky.material.uniforms.uTime) sky.material.uniforms.uTime.value = t;
  const fp = fireGeo.attributes.position.array;
  for (let i = 0; i < FIRE_N; i++) {
    const b = i * 3;
    fp[b] = fireBase[b] + Math.sin(t * 0.7 + fireBase[b + 1]) * 0.28;
    fp[b + 1] = fireBase[b + 1] + Math.sin(t * 1.4 + i) * 0.22;
    fp[b + 2] = fireBase[b + 2] + Math.cos(t * 0.45 + i) * 0.22;
  }
  fireGeo.attributes.position.needsUpdate = true;
  smokes.forEach((m, i) => {
    const u = (t * 0.1 + m.userData.phase) % 1;
    m.position.y = m.userData.base + u * 1.6;
    m.material.opacity = (1 - u) * 0.28;
    m.lookAt(camera.position);
  });
  coneMat.opacity = 0.07 + Math.sin(t * 1.6) * 0.02;
  cinema.render();
  const now = performance.now();
  fpsSamp.push(now);
  while (fpsSamp.length && now - fpsSamp[0] > 1000) fpsSamp.shift();
  window.__bw.drawCalls = cinema.calls();
  window.__bw.fps = fpsSamp.length;
  window.__bw.frames = (window.__bw.frames || 0) + 1;
  requestAnimationFrame(tick);
}
tick();
document.body.classList.add("ready");
