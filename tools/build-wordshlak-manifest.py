#!/usr/bin/env python3
"""Build two balanced 60-card Wordshlak catalogs with strict single-overlap spelling."""
import collections, json, random
from pathlib import Path

OBJECT_DONE = [
    ('шлакоблок','окунь','./packs/media/images/wordshlak/shlakoblockun.png'),
    ('кот','торт','./packs/media/images/wordshlak/hybrid-1-02.jpg'),
    ('крыса','сало','./packs/media/images/wordshlak/hybrid-1-03.jpg'),
    ('крокодил','люстра','./packs/media/images/wordshlak/hybrid-1-04.jpg'),
    ('пчела','лампа','./packs/media/images/wordshlak/pchelampa.jpg'),
]
# One distinct animal per new animal-object card; keep the objects varied too.
OBJECT_MORE = [
('антилопа','лопата'),('бабочка','кастрюля'),('бизон','зонт'),('бобр','обруч'),('вомбат','батарея'),
('ворона','наушники'),('выдра','расчёска'),('геккон','конверт'),('ёж','журнал'),('жаба','батарея'),
('жираф','фартук'),('заяц','циркуль'),('игуана','ананас'),('кабан','ананас'),('капибара','барабан'),
('каракал','калькулятор'),('кенгуру','ручка'),('коала','ластик'),('кобра','браслет'),('коза','зарядка'),
('косуля','ящик'),('рыба','банан'),('кролик','кружка'),('крот','торт'),('лама','машинка'),
('ласка','скатерть'),('лемур','рюкзак'),('ленивец','циркуль'),('мангуст','термос'),('медуза','зарядка'),
('морж','журнал'),('нерпа','парта'),('норка','кастрюля'),('носорог','грабли'),('носуха','халат'),
('оса','сахарница'),('осёл','ёлка'),('осётр','труба'),('павлин','линейка'),('панда','атлас'),
('пантера','расчёска'),('пеликан','антенна'),('пингвин','винт'),('питон','ноты'),('скат','атлас'),
('слон','ноты'),('сом','молоток'),('сорока','кастрюля'),('сурок','окуляр'),('тигр','грабли'),
('утконос','носки'),('фазан','антенна'),('хамелеон','ноты'),('черепаха','халат'),('щука','кастрюля'),
]
ANIMAL_DONE = [
    ('кот','тюлень','./packs/media/images/wordshlak/kotyulen.jpg'),
    ('лиса','сапсан','./packs/media/images/wordshlak/lisapsan.jpg'),
    ('сова','варан','./packs/media/images/wordshlak/sovaran.jpg'),
    ('горилла','лама','./packs/media/images/wordshlak/gorillama.jpg'),
    ('зебра','рак','./packs/media/images/wordshlak/zebrak.jpg'),
]
ANIMALS = '''кот енот бегемот кашалот носорог барсук суслик сурок кролик хомяк ёж морж жук паук хорёк кузнечик мотылёк слон дельфин пингвин баран кабан фазан варан питон крокодил козёл лемур кенгуру олень заяц тигр жираф бобр осёл орёл филин пеликан баклан воробей соловей индюк гриф павлин журавль сорока ворона лиса крыса мышь панда коала пума лама горилла выдра зебра кобра пантера антилопа белка утка щука собака кошка курица цапля сова корова рыба пчела акула нерпа тюлень хамелеон ящерица черепаха оса гиена бабочка стрекоза медуза карась окунь рак краб лягушка жаба анаконда гадюка гусеница улитка лань кабарга зубр бизон лось коза лошадь осётр лосось кефаль стерлядь треска тритон саламандра сурикат мангуст барс каракал рысь шакал волк койот норка соболь ласка скунс бурундук крот утконос капибара ленивец опоссум тапир носуха агама игуана геккон скат сом форель косуля росомаха верблюд муравьед морскойкотик кабанчик осьминог паук-птицеед''' .split()
BLOCKED = {'лиса','жаба','лягушка','кабан'}  # avoid overusing the most repeated/rejected examples
PRO_ANIMALS = {
    'вомбат','геккон','утконос','носуха','лемур','муравьед','варан','капибара','барс','кобра',
    'паук-птицеед','кабарга','каракал','мангуст','росомаха','носуха','анаконда',
    'стерлядь','кефаль','осётр','сапсан','фазан','кашалот','саламандра','нерпа',
}


def overlap_len(a, b):
    return max((n for n in range(1, min(len(a), len(b)) + 1) if a[-n:].casefold() == b[:n].casefold()), default=0)

def make_card(left, right, theme, image):
    n = overlap_len(left, right)
    if not n:
        raise ValueError(f'No contiguous overlap: {left!r} + {right!r}')
    word = left + right[n:]
    if word in {left, right}:
        raise ValueError(f'Not a hybrid: {left} + {right} -> {word}')
    ready = (Path(__file__).resolve().parents[1] / image.removeprefix('./')).is_file()
    animals = ([right] if theme == 1 and left == 'шлакоблок' else
               [left] if theme == 1 else [left, right])
    difficulty = 'pro' if any(animal in PRO_ANIMALS for animal in animals) else 'standard'
    return {'left': left, 'right': right, 'word': word, 'overlap': left[-n:], 'image': image,
            'theme': theme, 'special': left == 'шлакоблок', 'difficulty': difficulty,
            'status': 'ready' if ready else 'pending'}

if len(OBJECT_MORE) != 55 or len({a for a, _ in OBJECT_MORE}) != 55:
    raise SystemExit('Object theme must add exactly 55 distinct animals.')
object_done_cards = [make_card(a,b,1,img) for a,b,img in OBJECT_DONE]
object_cards = object_done_cards + [
    make_card(a,b,1,f'./packs/media/images/wordshlak/hybrid-1-{i:02d}.jpg')
    for i,(a,b) in enumerate(OBJECT_MORE,6)
]

# Pick 55 diverse animal-animal pairs. Each animal can appear at most 3 times
# across both themes; existing object-theme animals consume one appearance.
base_pairs = [(a,b) for a,b,_ in ANIMAL_DONE]
object_animals = collections.Counter(c['right'] if c['special'] else c['left'] for c in object_cards)
base_counts = collections.Counter(x for pair in base_pairs for x in pair)
all_animals = sorted(set(ANIMALS) - BLOCKED)
caps = {a: max(0, 3 - object_animals[a] - base_counts[a]) for a in all_animals}
used_words = {a + b[overlap_len(a,b):] for a,b in base_pairs}
edges=[]
for a in all_animals:
    for b in all_animals:
        n=overlap_len(a,b)
        w=a+b[n:]
        if n >= 2 and a != b and w not in (a,b) and w not in used_words:
            edges.append((a,b,w,n))
selected=[]
for seed in range(8000):
    rng=random.Random(seed)
    pool=edges[:]
    rng.shuffle(pool)
    counts=base_counts.copy()
    words=set(used_words)
    choice=[]
    for _ in range(55):
        candidates=[e for e in pool if e[2] not in words and counts[e[0]]<caps.get(e[0],0) and counts[e[1]]<caps.get(e[1],0)]
        if not candidates: break
        def score(e):
            a,b,w,n=e
            return (counts[a]+counts[b])*10 - n*2 + rng.random()*2
        e=min(candidates,key=score)
        choice.append(e)
        words.add(e[2]);counts[e[0]]+=1;counts[e[1]]+=1
    if len(choice)>len(selected): selected=choice
    if len(selected)==55: break
if len(selected)!=55:
    raise SystemExit(f'Could not find 55 balanced animal pairs; found {len(selected)}')

animal_cards = [make_card(a,b,2,f'./packs/media/images/wordshlak/hybrid-2-{i:02d}.jpg')
                for i,(a,b,_,_) in enumerate(selected,6)]
animal_cards = [make_card(a,b,2,img) for (a,b,_,_),img in zip(selected,[f'./packs/media/images/wordshlak/hybrid-2-{i:02d}.jpg' for i in range(6,61)])]
cards=object_cards+[make_card(a,b,2,img) for a,b,img in ANIMAL_DONE]+animal_cards
if len({c['word'].casefold() for c in cards}) != 120:
    raise SystemExit('All 120 hybrid names must be unique across both themes.')
if len({(c['left'].casefold(), c['right'].casefold()) for c in cards}) != 120:
    raise SystemExit('All 120 source pairs must be unique.')
for theme in (1,2):
    subset=[c for c in cards if c['theme']==theme]
    if len(subset)!=60 or len({c['word'] for c in subset})!=60:
        raise SystemExit(f'Theme {theme}: expected 60 unique cards, got {len(subset)}')
    for c in subset:
        n=overlap_len(c['left'],c['right'])
        if c['word']!=c['left']+c['right'][n:] or c['overlap']!=c['left'][-n:]:
            raise SystemExit(f'Invalid overlap: {c}')
Path(__file__).resolve().parents[1].joinpath('tools/wordshlak-pairs.json').write_text(
    json.dumps(cards,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')

freq=collections.Counter()
for c in cards:
    if c['theme']==1:
        freq[c['left']]+=1
    else:
        freq[c['left']]+=1;freq[c['right']]+=1
print('Wrote 60 object-animal + 60 animal-animal cards; ready images:',sum(c['status']=='ready' for c in cards))
print('Max total appearances for any animal:',max(freq.values()))
print('New animal pairs:',[(c['left'],c['right'],c['word']) for c in animal_cards[:10]])
