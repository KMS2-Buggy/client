const assert = require('node:assert/strict');
const { M2dReader, M2dWriter } = require('maple2-file');
const reader = new M2dReader(process.argv[2]);
const models = new Set(new M2dReader(process.argv[3]).files.map(entry => entry.name));
const images = new Set(new M2dReader(process.argv[4]).files.map(entry => entry.name));
const output = M2dWriter.fromReader(reader);
output.filePath = process.argv[5];

const balloon = '1/18/11820359_c_mtwedding03/11820359_c_mtwedding03.nif';
const dressIcon = 'item/icon/12220044.png';
assert(models.has(balloon), balloon);
assert(images.has(dressIcon), dressIcon);
const balloonIds = new Set(['11820359', '11820360']);
const dressIds = new Set(['12220044', '12220679', '12220719']);
const appearances = new Set();
const changes = new Map();
for (const entry of output.files) {
    const item = entry.name.match(/^item\/\d\/\d{2}\/(\d+)\.xml$/);
    if (item) {
        const xml = reader.getBytes(entry).getBuffer().toString('utf8');
        if (/^1(?:1[0-9]|2[0-2])/.test(item[1]) &&
            /<property\b[^>]*\bskin="1"/.test(xml) &&
            /<limit\b[^>]*\bgenderLimit="[01]"/.test(xml)) appearances.add(item[1]);
    }
}
function replaceAttribute(tag, name, value) {
    return tag.replace(new RegExp('\\b' + name + '="[^"]*"', 'g'), name + '="' + value + '"');
}
function renderForBoth(xml) {
    return xml.replace(/<slot\b[^>]*>[\s\S]*?<\/slot>/g, slot => {
        const genders = new Set([...slot.matchAll(/<asset\b[^>]*\bgender="([012])"/g)].map(match => match[1]));
        if (genders.size !== 1 || genders.has('2')) return slot;
        return slot.replace(/<asset\b[^>]*(?:\/>|>[\s\S]*?<\/asset>)/g, asset => {
            const gender = asset.match(/\bgender="([01])"/)?.[1];
            return gender == null ? asset : asset + '\n' + replaceAttribute(asset, 'gender', gender === '0' ? '1' : '0');
        });
    });
}
for (const entry of output.files) {
    const match = entry.name.match(/^(item|itempreset)\/\d\/\d{2}\/(\d+)\.xml$/);
    if (!match) continue;
    const [, kind, id] = match;
    if (kind === 'itempreset' && !appearances.has(id) && !balloonIds.has(id)) continue;
    const before = reader.getBytes(entry).getBuffer().toString('utf8');
    let xml = before;
    if (kind === 'item') {
        xml = xml.replace(/<life\b[^>]*>/g, tag => tag.replace(/\b(usePeriod|expirationType)="[^"]*"/g, '$1="0"')
            .replace(/\b(expirationPeriod|expirationPeriodTextured)="[^"]*"/g, '$1=""'));
        xml = xml.replace(/<limit\b[^>]*>/g, tag => {
            let next = tag.replace(/\b(transferType|globalTransferType(?:NA)?)="[^"]*"/g, '$1="0"');
            if (appearances.has(id)) next = replaceAttribute(next, 'genderLimit', '2');
            return next;
        });
        xml = xml.replace(/<property\b[^>]*>/g, tag => tag.replace(/\b(tradableCount|globalTradableCount(?:NA)?)="[^"]*"/g, '$1="0"'));
    }
    if (balloonIds.has(id)) {
        assert(xml.includes('11850133_C_MTOlympos01'), entry.name);
        xml = xml.replace(/(?:urn:gamebryo-animation:)?urn:11850133_C_MTOlympos01/g, 'Data/Resource/Model/Item/' + balloon)
            .replace(/\b(characterIdle|characterBattleIdle)="Item\/SpecialSkin\/Olympos\/Eff_Olympos_Mantle_Idle_01\.xml"/g, '$1=""');
    }
    if (kind === 'item' && dressIds.has(id)) {
        assert(xml.includes('item/icon/12220048.png'), entry.name);
        xml = xml.replaceAll('item/icon/12220048.png', dressIcon);
    }
    if (appearances.has(id)) xml = renderForBoth(xml);
    if (xml !== before) {
        entry.setData(xml);
        changes.set(entry.name, xml);
    }
}
assert(changes.size > 1000);
output.save();
setImmediate(() => console.log('Changed records:', changes.size, 'cross-gender skins:', appearances.size));
