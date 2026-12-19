// MacDive exports in « Canadian » units (feet, psi, Celsius) rewritten in Imperial units before the core reads them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canadianToImperial, isCanadianMacDive } from '../../app/src/lib/macdive-units.js';

const file = (units) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE dives SYSTEM "http://www.mac-dive.com/macdive_logbook.dtd">
<dives>
    <units>${units}</units>
    <schema>2.2.0</schema>
    <dive>
        <maxDepth>179.50</maxDepth>
        <tempAir>0.00</tempAir>
        <tempHigh>7.22</tempHigh>
        <tempLow>6.67</tempLow>
        <visibility></visibility>
        <gases><gas><tankSize>100</tankSize><workingPressure>3442</workingPressure></gas></gases>
        <samples>
            <sample><time>0.00</time><depth>3.20</depth><temperature>-1.5</temperature></sample>
            <sample><time>10.00</time><depth>8.90</depth><temperature></temperature></sample>
        </samples>
    </dive>
</dives>`;

test('a Canadian MacDive export is recognised from its first bytes', () => {
  assert.equal(isCanadianMacDive(file('Canadian')), true);
  assert.equal(isCanadianMacDive(file('Imperial')), false);
  assert.equal(isCanadianMacDive(file('Metric')), false);
  assert.equal(isCanadianMacDive('<divelog><units>Canadian</units></divelog>'), false);
});

test('Canadian becomes Imperial with its temperatures in Fahrenheit; depths, pressures and sizes are kept', () => {
  const out = canadianToImperial(file('Canadian'));
  assert.match(out, /<units>Imperial<\/units>/);
  assert.match(out, /<maxDepth>179.50<\/maxDepth>/);
  assert.match(out, /<workingPressure>3442<\/workingPressure>/);
  assert.match(out, /<tankSize>100<\/tankSize>/);
  assert.match(out, /<tempAir>32<\/tempAir>/);
  assert.match(out, /<tempHigh>44.996<\/tempHigh>/);
  assert.match(out, /<tempLow>44.006<\/tempLow>/);
  assert.match(out, /<temperature>29.3<\/temperature>/);
  assert.match(out, /<temperature><\/temperature>/, 'an empty temperature stays empty');
});

test('Metric and Imperial exports, and other files, are left as they are', () => {
  for (const units of ['Metric', 'Imperial']) assert.equal(canadianToImperial(file(units)), file(units));
  const other = '<divelog><dive><temperature>7.2</temperature></dive></divelog>';
  assert.equal(canadianToImperial(other), other);
});
