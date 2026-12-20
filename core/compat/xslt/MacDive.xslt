<!-- SPDX-License-Identifier: GPL-2.0 -->
<!--
  Benthic's copy of Subsurface's xslt/MacDive.xslt. Loaded in priority over Subsurface's file of the same name
  (core/compat/qthelper_compat.cpp); Subsurface's file is not modified. A change of the Subsurface pin must re-port
  it: compare this file with the pinned xslt/MacDive.xslt and carry the changes over. Everything is as in Subsurface's
  stylesheet except the dive site (decided 16 December 2026):

  - Subsurface joined the fields country, location and site (or site/country, site/location, site/name) with " / " into
    the dive's one location. The dive site is now named after the most specific field: site (site/name), else the
    location, else the country; the country goes to the site's taxonomy as the country, the location as the free-text
    place of benthic-geo.xsl.
  - GPS (lat, lon; not 0) goes on the site.
  - A rebreather dive (decided 20 December 2026). Subsurface's stylesheet ignores MacDive's dive types, the samples'
    ppo2 and the events block, so a CCR dive came in as open circuit with no setpoint. Now:
    - the dive mode: CCR when a type of the dive is CCR, eCCR, mCCR or Closed Circuit (any case); PSCR when one is SCR,
      pSCR or Semi-Closed; otherwise open circuit, as before (dctype on the dive computer);
    - for a CCR dive only, every event named "Set Point ..." whose detail (else name) ends with a value in brackets,
      "Set Point High (1.30)", becomes a setpoint change ("SP change", type 20 = SAMPLE_EVENT_PO2, value in mbar), as
      Subsurface writes them;
    - when a CCR dive has such events, they are the source of the setpoint (decided 20 December 2026): a sample's
      setpoint (po2 on the sample, Subsurface's sample setpoint) is the value of the last event at or before its time.
      Before the first event: when the first event is a High one ("High" in its name or detail) and a Low one exists,
      the Low one's value, and a setpoint change at 0:00 with it is added (the High one's value when the first is a
      Low one); otherwise no setpoint before the first event;
    - only when a CCR dive has no setpoint event, the samples' ppo2 is the setpoint the computer held when it is made
      of fixed plateaus: at most 10 changes of value over the dive. A trace that changes more often is a cell reading
      or a computed ppO2 and is not kept.
    - for a CCR dive with exactly one cylinder, that cylinder is the diluent (use='diluent', as Subsurface writes it);
      with several cylinders nothing is guessed and they stay open-circuit gases.
  - The deco model and the dive types (decided 20 December 2026):
    - decoModel goes on the dive computer as extra data "Deco model" (libdivecomputer's key), as written; when it holds
      gradient factors, « ZHL-16C GF 50/75 », they also go as "GF Low" and "GF High", in percent, as Subsurface's
      uddf.xslt writes them (template bc-md-gf: anything it cannot read surely writes no GF);
    - the dive types (types/type) become tags with the tags and the entry type, in the file's order, each once whatever
      its case (the first spelling is kept). gasModel is not read: it repeats the types.
  The country list and the taxonomy rules are in benthic-geo.xsl. The sites of a file are given an uuid each (the
  dive's position in the file) and a dive points to its site with divesiteid; read_import_file renumbers the sites
  of a file once it is read, so that those of another file do not meet them, and joins the sites that are the same.
-->
<xsl:stylesheet xmlns:xsl="http://www.w3.org/1999/XSL/Transform" version="1.0">
  <xsl:strip-space elements="*"/>
  <xsl:include href="benthic-geo.xsl"/>
  <xsl:include href="commonTemplates.xsl"/>
  <xsl:output method="xml" indent="yes"/>

  <xsl:template match="/">
    <divelog program='subsurface-import' version='2'>
      <settings>
        <xsl:for-each select="/dives/dive">
          <divecomputerid deviceid="ffffffff">
            <xsl:attribute name="model">
              <xsl:value-of select="computer"/>
            </xsl:attribute>
            <xsl:attribute name="serial">
              <xsl:value-of select="serial"/>
            </xsl:attribute>
          </divecomputerid>
        </xsl:for-each>
      </settings>
      <divesites>
        <xsl:for-each select="/dives/dive">
          <xsl:variable name="name"><xsl:call-template name="bc-md-name"/></xsl:variable>
          <xsl:variable name="gps"><xsl:call-template name="bc-md-gps"/></xsl:variable>
          <xsl:if test="$name != '' or $gps != ''">
            <xsl:call-template name="bc-md-site">
              <xsl:with-param name="uuid" select="position()"/>
              <xsl:with-param name="name" select="$name"/>
              <xsl:with-param name="gps" select="$gps"/>
            </xsl:call-template>
          </xsl:if>
        </xsl:for-each>
      </divesites>
      <dives>
        <xsl:apply-templates select="/dives/dive"/>
      </dives>
    </divelog>
  </xsl:template>

  <!-- The fields of a dive's site: the layout with a site element (site/country, site/location, site/name), or the flat
       one (country, location, site). -->
  <xsl:template name="bc-md-name">
    <xsl:choose>
      <xsl:when test="site/country|site/location|site/name|site/lat|site/lon">
        <xsl:choose>
          <xsl:when test="normalize-space(site/name) != ''"><xsl:value-of select="normalize-space(site/name)"/></xsl:when>
          <xsl:when test="normalize-space(site/location) != ''"><xsl:value-of select="normalize-space(site/location)"/></xsl:when>
          <xsl:otherwise><xsl:value-of select="normalize-space(site/country)"/></xsl:otherwise>
        </xsl:choose>
      </xsl:when>
      <xsl:otherwise>
        <xsl:choose>
          <xsl:when test="normalize-space(site) != ''"><xsl:value-of select="normalize-space(site)"/></xsl:when>
          <xsl:when test="normalize-space(location) != ''"><xsl:value-of select="normalize-space(location)"/></xsl:when>
          <xsl:otherwise><xsl:value-of select="normalize-space(country)"/></xsl:otherwise>
        </xsl:choose>
      </xsl:otherwise>
    </xsl:choose>
  </xsl:template>

  <!-- GPS coordinates of 0 0 are discarded, as in Subsurface's stylesheet. -->
  <xsl:template name="bc-md-gps">
    <xsl:choose>
      <xsl:when test="site/country|site/location|site/name|site/lat|site/lon">
        <xsl:if test="site/lat != 0">
          <xsl:value-of select="concat(site/lat, ' ', site/lon)"/>
        </xsl:if>
      </xsl:when>
      <xsl:when test="siteLat != 0">
        <xsl:value-of select="concat(siteLat, ' ', siteLon)"/>
      </xsl:when>
      <xsl:when test="sitelat != 0">
        <xsl:value-of select="concat(sitelat, ' ', sitelon)"/>
      </xsl:when>
    </xsl:choose>
  </xsl:template>

  <xsl:template name="bc-md-site">
    <xsl:param name="uuid"/>
    <xsl:param name="name"/>
    <xsl:param name="gps"/>
    <xsl:choose>
      <xsl:when test="site/country|site/location|site/name|site/lat|site/lon">
        <xsl:call-template name="bc-site">
          <xsl:with-param name="uuid" select="$uuid"/>
          <xsl:with-param name="name" select="$name"/>
          <xsl:with-param name="gps" select="$gps"/>
          <xsl:with-param name="country" select="site/country"/>
          <xsl:with-param name="place" select="site/location"/>
        </xsl:call-template>
      </xsl:when>
      <xsl:otherwise>
        <xsl:call-template name="bc-site">
          <xsl:with-param name="uuid" select="$uuid"/>
          <xsl:with-param name="name" select="$name"/>
          <xsl:with-param name="gps" select="$gps"/>
          <xsl:with-param name="country" select="country"/>
          <xsl:with-param name="place" select="location"/>
        </xsl:call-template>
      </xsl:otherwise>
    </xsl:choose>
  </xsl:template>

  <xsl:variable name="bc-md-lower" select="'abcdefghijklmnopqrstuvwxyz'"/>
  <xsl:variable name="bc-md-upper" select="'ABCDEFGHIJKLMNOPQRSTUVWXYZ'"/>

  <!-- The dive mode from MacDive's types (context: a dive): CCR, PSCR, or empty for open circuit. -->
  <xsl:template name="bc-md-mode">
    <xsl:variable name="types" select="types/type"/>
    <xsl:choose>
      <xsl:when test="$types[contains('|CCR|ECCR|MCCR|CLOSED CIRCUIT|', concat('|', translate(normalize-space(.), $bc-md-lower, $bc-md-upper), '|'))]">CCR</xsl:when>
      <xsl:when test="$types[contains('|SCR|PSCR|SEMI-CLOSED|SEMI CLOSED|', concat('|', translate(normalize-space(.), $bc-md-lower, $bc-md-upper), '|'))]">PSCR</xsl:when>
    </xsl:choose>
  </xsl:template>

  <!-- The gradient factors of a deco model text, « ZHL-16C GF 50/75 »: the numbers around the "/" after "GF" (any
       case), in percent, or as fractions when both have a decimal point and the high one is at most 1 (« GF 0.3/0.8 »).
       Written only when 0 <= low <= high <= 100 and high > 0; anything else writes nothing. -->
  <xsl:template name="bc-md-gf">
    <xsl:param name="text"/>
    <xsl:variable name="upper" select="translate($text, $bc-md-lower, $bc-md-upper)"/>
    <xsl:if test="contains($upper, 'GF')">
      <xsl:variable name="rest" select="translate(normalize-space(substring-after($upper, 'GF')), ',', '.')"/>
      <xsl:variable name="lowText" select="normalize-space(substring-before($rest, '/'))"/>
      <xsl:variable name="highText" select="substring-before(concat(normalize-space(substring-after($rest, '/')), ' '), ' ')"/>
      <xsl:variable name="fractions" select="contains($lowText, '.') and contains($highText, '.') and number($highText) &lt;= 1"/>
      <xsl:variable name="low" select="number($lowText) * (1 + 99 * $fractions)"/>
      <xsl:variable name="high" select="number($highText) * (1 + 99 * $fractions)"/>
      <xsl:if test="$lowText != '' and $highText != '' and $low = $low and $high = $high and $low &gt;= 0 and $low &lt;= $high and $high &gt; 0 and $high &lt;= 100">
        <extradata key="GF Low" value="{round($low)}"/>
        <extradata key="GF High" value="{round($high)}"/>
      </xsl:if>
    </xsl:if>
  </xsl:template>

  <!-- The value of a "Set Point ... (1.30)" event in bar (context: an event): from the detail, else the name. -->
  <xsl:template name="bc-md-sp-value">
    <xsl:variable name="fromDetail" select="number(translate(normalize-space(substring-before(substring-after(detail, '('), ')')), ',', '.'))"/>
    <xsl:choose>
      <xsl:when test="$fromDetail &gt; 0"><xsl:value-of select="$fromDetail"/></xsl:when>
      <xsl:otherwise><xsl:value-of select="number(translate(normalize-space(substring-before(substring-after(name, '('), ')')), ',', '.'))"/></xsl:otherwise>
    </xsl:choose>
  </xsl:template>

  <!-- A setpoint change in Subsurface's form: value in bar, time in seconds. -->
  <xsl:template name="bc-md-sp-event">
    <xsl:param name="bar"/>
    <xsl:param name="timeSec"/>
    <event type="20" name="SP change">
      <xsl:attribute name="time">
        <xsl:call-template name="timeConvert">
          <xsl:with-param name="timeSec" select="$timeSec"/>
        </xsl:call-template>
      </xsl:attribute>
      <xsl:attribute name="value"><xsl:value-of select="round($bar * 1000)"/></xsl:attribute>
    </event>
  </xsl:template>

  <xsl:template match="dive">
    <xsl:variable name="units" select="/dives/units"/>
    <xsl:variable name="bcMode"><xsl:call-template name="bc-md-mode"/></xsl:variable>
    <!-- The setpoint events of a CCR dive: "Set Point ..." with a value in brackets, in the detail or the name. -->
    <xsl:variable name="bcSpEvents" select="events/event[$bcMode = 'CCR'
        and (starts-with(normalize-space(name), 'Set Point') or starts-with(normalize-space(detail), 'Set Point'))
        and (number(translate(normalize-space(substring-before(substring-after(detail, '('), ')')), ',', '.')) &gt; 0
          or number(translate(normalize-space(substring-before(substring-after(name, '('), ')')), ',', '.')) &gt; 0)]"/>
    <!-- The samples' ppo2 of a CCR dive, and whether it is made of fixed plateaus: at most 10 changes of value (the
         first sample counts as one). -->
    <xsl:variable name="bcPpo2" select="samples/sample[$bcMode = 'CCR' and number(ppo2) &gt; 0]"/>
    <xsl:variable name="bcPpo2Changes"
        select="count($bcPpo2[number(ppo2) != number(preceding-sibling::sample[number(ppo2) &gt; 0][1]/ppo2)])"/>
    <xsl:variable name="bcPlateaus" select="not($bcSpEvents) and count($bcPpo2) &gt; 0 and $bcPpo2Changes &lt;= 11"/>
    <!-- The setpoint before the first event: the Low event's when the first is a High one, the High event's when the first
         is a Low one ("High" or "Low" in the name or the detail); none otherwise, or when the first event is at 0:00. -->
    <xsl:variable name="bcSpFirst" select="$bcSpEvents[1]"/>
    <xsl:variable name="bcSpFirstText" select="translate(concat($bcSpFirst/name, ' ', $bcSpFirst/detail), $bc-md-lower, $bc-md-upper)"/>
    <xsl:variable name="bcSpLows" select="$bcSpEvents[contains(translate(concat(name, ' ', detail), $bc-md-lower, $bc-md-upper), 'LOW')]"/>
    <xsl:variable name="bcSpHighs" select="$bcSpEvents[contains(translate(concat(name, ' ', detail), $bc-md-lower, $bc-md-upper), 'HIGH')]"/>
    <xsl:variable name="bcSpStart" select="($bcSpLows[contains($bcSpFirstText, 'HIGH') and not(contains($bcSpFirstText, 'LOW'))]
        | $bcSpHighs[contains($bcSpFirstText, 'LOW') and not(contains($bcSpFirstText, 'HIGH'))])[1][number($bcSpFirst/time) &gt; 0]"/>
    <!-- A CCR dive's one cylinder is its diluent. -->
    <xsl:variable name="bcDiluent" select="$bcMode = 'CCR' and count(gases/gas) + count(o2percent[. != '']) = 1"/>

    <!-- Count the amount of temeprature samples during the dive -->
    <xsl:variable name="temperatureSamples">
      <xsl:call-template name="temperatureSamples" select="/dives/dive/samples">
        <xsl:with-param name="units" select="$units"/>
      </xsl:call-template>
    </xsl:variable>

    <!-- Count the amount of pressure samples during the dive -->
    <xsl:variable name="pressureSamples">
      <xsl:call-template name="pressureSamples" select="/dives/dive/samples"/>
    </xsl:variable>

    <dive>
      <xsl:attribute name="number">
        <xsl:choose>
          <xsl:when test="divenumber != ''">
            <xsl:value-of select="divenumber"/>
          </xsl:when>
          <xsl:otherwise>
            <xsl:value-of select="diveNumber"/>
          </xsl:otherwise>
        </xsl:choose>
      </xsl:attribute>

      <xsl:if test="rating != ''">
        <xsl:attribute name="rating">
          <xsl:value-of select="rating"/>
        </xsl:attribute>
      </xsl:if>

      <xsl:attribute name="date">
        <xsl:value-of select="date"/>
      </xsl:attribute>

      <xsl:attribute name="duration">
        <xsl:call-template name="timeConvert">
          <xsl:with-param name="timeSec" select="duration"/>
          <xsl:with-param name="units" select="$units"/>
        </xsl:call-template>
      </xsl:attribute>

      <!-- The tags, the entry type and the dive types, in the file's order; an empty one or one already written (any
           case) is left out. -->
      <xsl:variable name="bcTags" select="(tags/tag|entryType|types/type)[normalize-space(.) != '']"/>
      <xsl:attribute name="tags">
        <xsl:for-each select="$bcTags">
          <xsl:variable name="pos" select="position()"/>
          <xsl:variable name="key" select="translate(normalize-space(.), $bc-md-lower, $bc-md-upper)"/>
          <xsl:if test="not($bcTags[position() &lt; $pos][translate(normalize-space(.), $bc-md-lower, $bc-md-upper) = $key])">
            <xsl:if test="$bcTags[position() &lt; $pos]">,</xsl:if>
            <xsl:value-of select="normalize-space(.)"/>
          </xsl:if>
        </xsl:for-each>
      </xsl:attribute>

      <xsl:variable name="delta">
        <xsl:value-of select="sampleInterval"/>
      </xsl:variable>

      <xsl:variable name="site-name"><xsl:call-template name="bc-md-name"/></xsl:variable>
      <xsl:variable name="site-gps"><xsl:call-template name="bc-md-gps"/></xsl:variable>
      <xsl:if test="$site-name != '' or $site-gps != ''">
        <xsl:attribute name="divesiteid">
          <xsl:value-of select="count(preceding-sibling::dive) + 1"/>
        </xsl:attribute>
      </xsl:if>

      <notes>
        <xsl:value-of select="notes"/>
      </notes>

      <xsl:if test="o2percent != ''">
        <cylinder>
          <xsl:attribute name="o2">
            <xsl:value-of select="concat(o2percent, '%')"/>
          </xsl:attribute>
          <xsl:if test="$bcDiluent"><xsl:attribute name="use">diluent</xsl:attribute></xsl:if>
        </cylinder>
      </xsl:if>

      <xsl:for-each select="gases/gas">
        <cylinder>
          <xsl:if test="oxygen != ''">
            <xsl:attribute name="o2">
              <xsl:value-of select="concat(oxygen, '%')"/>
            </xsl:attribute>
          </xsl:if>
          <xsl:if test="helium != ''">
            <xsl:attribute name="he">
              <xsl:value-of select="concat(helium, '%')"/>
            </xsl:attribute>
          </xsl:if>
          <xsl:if test="pressureStart &gt; 0">
            <xsl:attribute name="start">
              <xsl:call-template name="pressureConvert">
                <xsl:with-param name="number" select="pressureStart"/>
                <xsl:with-param name="units" select="$units"/>
              </xsl:call-template>
            </xsl:attribute>
          </xsl:if>
          <xsl:if test="pressureEnd &gt; 0">
            <xsl:attribute name="end">
              <xsl:call-template name="pressureConvert">
                <xsl:with-param name="number" select="pressureEnd"/>
                <xsl:with-param name="units" select="$units"/>
              </xsl:call-template>
            </xsl:attribute>
          </xsl:if>
          <xsl:if test="tankSize &gt; 0">
            <xsl:attribute name="size">
              <xsl:call-template name="sizeConvert">
                <xsl:with-param name="singleSize" select="tankSize"/>
                <xsl:with-param name="double" select="double"/>
                <xsl:with-param name="pressure" select="workingPressure"/>
                <xsl:with-param name="units" select="$units"/>
              </xsl:call-template>
            </xsl:attribute>
          </xsl:if>
          <xsl:if test="workingPressure &gt; 0">
            <xsl:attribute name="workpressure">
              <xsl:call-template name="pressureConvert">
                <xsl:with-param name="number" select="workingPressure"/>
                <xsl:with-param name="units" select="$units"/>
              </xsl:call-template>
            </xsl:attribute>
          </xsl:if>
          <xsl:if test="tankName != ''">
            <xsl:attribute name="description">
              <xsl:value-of select="tankName"/>
            </xsl:attribute>
          </xsl:if>
          <xsl:if test="$bcDiluent"><xsl:attribute name="use">diluent</xsl:attribute></xsl:if>
        </cylinder>
      </xsl:for-each>

      <xsl:for-each select="gases/gas">
        <event name="gaschange">
          <xsl:attribute name="time">
            <xsl:call-template name="sec2time">
              <xsl:with-param name="timeSec">
                <xsl:value-of select="sum(preceding-sibling::gas/duration)"/>
              </xsl:with-param>
            </xsl:call-template>
          </xsl:attribute>
          <xsl:attribute name="value">
            <xsl:value-of select="helium * 65536 + oxygen"/>
          </xsl:attribute>
        </event>
      </xsl:for-each>

      <xsl:if test="diveMaster">
        <divemaster>
          <xsl:value-of select="diveMaster"/>
        </divemaster>
      </xsl:if>
      <buddy>
        <xsl:for-each select="buddies/buddy">
          <xsl:choose>
            <xsl:when test="following-sibling::*[1] != ''">
              <xsl:value-of select="concat(., ', ')"/>
            </xsl:when>
            <xsl:otherwise>
              <xsl:value-of select="."/>
            </xsl:otherwise>
          </xsl:choose>
        </xsl:for-each>
      </buddy>

      <xsl:if test="weight != ''">
        <weightsystem>
          <xsl:attribute name="weight">
            <xsl:call-template name="weightConvert">
              <xsl:with-param name="weight" select="translate(weight, ',', '.')"/>
              <xsl:with-param name="units" select="$units"/>
            </xsl:call-template>
          </xsl:attribute>
          <xsl:attribute name="description">
            <xsl:value-of select="'unknown'"/>
          </xsl:attribute>
        </weightsystem>
      </xsl:if>

      <divecomputer deviceid="ffffffff">
        <xsl:attribute name="model">
          <xsl:value-of select="computer"/>
        </xsl:attribute>
        <xsl:if test="$bcMode != ''">
          <xsl:attribute name="dctype"><xsl:value-of select="$bcMode"/></xsl:attribute>
        </xsl:if>

        <xsl:choose>
          <xsl:when test="maxdepth != ''">
            <depth>
              <xsl:attribute name="max">
                <xsl:call-template name="depthConvert">
                  <xsl:with-param name="depth">
                    <xsl:value-of select="maxdepth"/>
                  </xsl:with-param>
                  <xsl:with-param name="units" select="$units"/>
                </xsl:call-template>
              </xsl:attribute>
              <xsl:attribute name="mean">
                <xsl:call-template name="depthConvert">
                  <xsl:with-param name="depth">
                    <xsl:value-of select="avgdepth"/>
                  </xsl:with-param>
                  <xsl:with-param name="units" select="$units"/>
                </xsl:call-template>
              </xsl:attribute>
            </depth>
          </xsl:when>
          <xsl:otherwise>
            <depth>
              <xsl:attribute name="max">
                <xsl:call-template name="depthConvert">
                  <xsl:with-param name="depth">
                    <xsl:value-of select="maxDepth"/>
                  </xsl:with-param>
                  <xsl:with-param name="units" select="$units"/>
                </xsl:call-template>
              </xsl:attribute>
              <xsl:attribute name="mean">
                <xsl:call-template name="depthConvert">
                  <xsl:with-param name="depth">
                    <xsl:value-of select="averageDepth"/>
                  </xsl:with-param>
                  <xsl:with-param name="units" select="$units"/>
                </xsl:call-template>
              </xsl:attribute>
            </depth>
          </xsl:otherwise>
        </xsl:choose>

        <temperature>

          <!-- If we have temperature reading and it is non-zero, we use
             it. If the temperature is zero, we only use it if we have
             temperature samples from the dive. -->
          <xsl:if test="tempAir != ''">
            <xsl:variable name="air">
              <xsl:call-template name="tempConvert">
                <xsl:with-param name="temp" select="tempAir"/>
                <xsl:with-param name="units" select="$units"/>
              </xsl:call-template>
            </xsl:variable>
            <xsl:if test="substring-before($air, ' ') != 0 or $temperatureSamples &gt; 0">
              <xsl:attribute name="air">
                <xsl:value-of select="$air"/>
              </xsl:attribute>
            </xsl:if>
          </xsl:if>

          <xsl:if test="tempLow != ''">
            <xsl:variable name="water">
              <xsl:call-template name="tempConvert">
                <xsl:with-param name="temp" select="tempLow"/>
                <xsl:with-param name="units" select="$units"/>
              </xsl:call-template>
            </xsl:variable>
            <xsl:if test="substring-before($water, ' ') != 0 or $temperatureSamples &gt; 0">
              <xsl:attribute name="water">
                <xsl:value-of select="$water"/>
              </xsl:attribute>
            </xsl:if>
          </xsl:if>

          <xsl:if test="tempair != ''">
            <xsl:variable name="air">
              <xsl:call-template name="tempConvert">
                <xsl:with-param name="temp" select="tempair"/>
                <xsl:with-param name="units" select="$units"/>
              </xsl:call-template>
            </xsl:variable>
            <xsl:if test="substring-before($air, ' ') != 0 or $temperatureSamples &gt; 0">
              <xsl:attribute name="air">
                <xsl:value-of select="$air"/>
              </xsl:attribute>
            </xsl:if>
          </xsl:if>
          <xsl:if test="templow != ''">
            <xsl:variable name="water">
              <xsl:call-template name="tempConvert">
                <xsl:with-param name="temp" select="temlow"/>
                <xsl:with-param name="units" select="$units"/>
              </xsl:call-template>
            </xsl:variable>
            <xsl:if test="substring-before($water, ' ') != 0 or $temperatureSamples &gt; 0">
              <xsl:attribute name="water">
                <xsl:value-of select="$water"/>
              </xsl:attribute>
            </xsl:if>
          </xsl:if>
        </temperature>

        <xsl:if test="current != ''">
          <extradata key="current" value="{current}"/>
        </xsl:if>

        <xsl:if test="surfaceConditions != ''">
          <extradata key="surfaceConditions" value="{surfaceConditions}"/>
        </xsl:if>

        <xsl:if test="entryType != ''">
          <extradata key="entryType" value="{entryType}"/>
        </xsl:if>

        <!-- The deco model as MacDive writes it, under libdivecomputer's key, and its gradient factors as
             Subsurface's uddf.xslt writes them. -->
        <xsl:if test="normalize-space(decoModel) != ''">
          <extradata key="Deco model" value="{normalize-space(decoModel)}"/>
          <xsl:call-template name="bc-md-gf">
            <xsl:with-param name="text" select="normalize-space(decoModel)"/>
          </xsl:call-template>
        </xsl:if>

        <xsl:for-each select="samples/sample">
          <sample>
            <xsl:attribute name="time">
              <xsl:call-template name="timeConvert">
                <xsl:with-param name="timeSec">
                  <xsl:value-of select="time"/>
                </xsl:with-param>
                <xsl:with-param name="units" select="$units"/>
              </xsl:call-template>
            </xsl:attribute>
            <xsl:attribute name="depth">
              <xsl:call-template name="depthConvert">
                <xsl:with-param name="depth">
                  <xsl:value-of select="depth"/>
                </xsl:with-param>
                <xsl:with-param name="units" select="$units"/>
              </xsl:call-template>
            </xsl:attribute>
            <xsl:if test="pressure != '' and $pressureSamples &gt; 0">
              <xsl:attribute name="pressure">
                <xsl:call-template name="pressureConvert">
                  <xsl:with-param name="number" select="pressure"/>
                  <xsl:with-param name="units" select="$units"/>
                </xsl:call-template>
              </xsl:attribute>
            </xsl:if>
            <xsl:if test="temperature != '' and $temperatureSamples &gt; 0">
              <xsl:attribute name="temp">
                <xsl:call-template name="tempConvert">
                  <xsl:with-param name="temp" select="temperature"/>
                  <xsl:with-param name="units" select="$units"/>
                </xsl:call-template>
              </xsl:attribute>
            </xsl:if>
            <!-- The setpoint: the last setpoint event so far (before the first, the start value), else, without events,
                 the ppo2 plateaus (Subsurface carries a sample's setpoint to the next ones). -->
            <xsl:choose>
              <xsl:when test="$bcSpEvents">
                <xsl:variable name="time" select="number(time)"/>
                <xsl:variable name="lastSp" select="($bcSpEvents[number(time) &lt;= $time][last()] | $bcSpStart[not($bcSpEvents[number(time) &lt;= $time])])[1]"/>
                <xsl:if test="$lastSp">
                  <xsl:attribute name="po2">
                    <xsl:for-each select="$lastSp"><xsl:call-template name="bc-md-sp-value"/></xsl:for-each>
                  </xsl:attribute>
                </xsl:if>
              </xsl:when>
              <xsl:when test="$bcPlateaus">
                <xsl:if test="number(ppo2) &gt; 0">
                  <xsl:attribute name="po2"><xsl:value-of select="number(ppo2)"/></xsl:attribute>
                </xsl:if>
              </xsl:when>
            </xsl:choose>
          </sample>

          <xsl:if test="alarm != '' and alarm != gas_change">
            <event>
              <xsl:attribute name="time">
                <xsl:call-template name="timeConvert">
                  <xsl:with-param name="timeSec">
                    <xsl:value-of select="time"/>
                  </xsl:with-param>
                  <xsl:with-param name="units" select="$units"/>
                </xsl:call-template>
              </xsl:attribute>
              <xsl:attribute name="name">
                <xsl:choose>
                  <xsl:when test="alarm = 'attention'">
                    <xsl:value-of select="'violation'"/>
                  </xsl:when>
                  <xsl:when test="alarm = 'ascent_rate'">
                    <xsl:value-of select="'ascent'"/>
                  </xsl:when>
                  <xsl:when test="alarm = 'deep_stop'">
                    <xsl:value-of select="'deepstop'"/>
                  </xsl:when>
                  <xsl:when test="alarm = 'deco'">
                    <xsl:value-of select="'deco stop'"/>
                  </xsl:when>
                  <xsl:when test="alarm = 'po2_high'">
                    <xsl:value-of select="'PO2'"/>
                  </xsl:when>
                  <xsl:when test="alarm = 'tissue_warning'">
                    <xsl:value-of select="'tissue level warning'"/>
                  </xsl:when>
                  <xsl:when test="alarm = 'user_depth_alarm'">
                    <xsl:value-of select="'maxdepth'"/>
                  </xsl:when>
                  <xsl:otherwise>
                    <xsl:value-of select="alarm"/>
                  </xsl:otherwise>
                </xsl:choose>
              </xsl:attribute>
            </event>
          </xsl:if>
        </xsl:for-each>

        <xsl:for-each select="$bcSpStart">
          <xsl:call-template name="bc-md-sp-event">
            <xsl:with-param name="bar"><xsl:call-template name="bc-md-sp-value"/></xsl:with-param>
            <xsl:with-param name="timeSec" select="0"/>
          </xsl:call-template>
        </xsl:for-each>
        <xsl:for-each select="$bcSpEvents">
          <xsl:call-template name="bc-md-sp-event">
            <xsl:with-param name="bar"><xsl:call-template name="bc-md-sp-value"/></xsl:with-param>
            <xsl:with-param name="timeSec" select="time"/>
          </xsl:call-template>
        </xsl:for-each>
      </divecomputer>

    </dive>
  </xsl:template>

  <!-- convert time in seconds to minutes:seconds -->
  <xsl:template name="timeConvert">
    <xsl:param name="timeSec"/>
    <xsl:param name="units"/>

    <xsl:if test="$timeSec != ''">
      <xsl:value-of select="concat(floor(number($timeSec) div 60), ':',    format-number(floor(number($timeSec) mod 60), '00'), ' min')"/>
    </xsl:if>
  </xsl:template>
  <!-- end convert time -->

  <!-- convert weight to kg -->
  <xsl:template name="weightConvert">
    <xsl:param name="weight"/>
    <xsl:param name="units"/>

    <xsl:choose>
      <xsl:when test="$weight &gt; 0">
        <xsl:choose>
          <xsl:when test="$units = 'Imperial'">
            <xsl:value-of select="concat(format-number(($weight * 0.453592), '#.##'), ' kg')"/>
          </xsl:when>
          <xsl:otherwise>
            <xsl:value-of select="concat($weight, ' kg')"/>
          </xsl:otherwise>
        </xsl:choose>
      </xsl:when>
      <xsl:otherwise>
        <xsl:value-of select="$weight"/>
      </xsl:otherwise>
    </xsl:choose>
  </xsl:template>
  <!-- end convert weight -->

  <xsl:template name="pressureSamples">
    <xsl:value-of select="count(descendant::pressure[. &gt; 0])"/>
  </xsl:template>

</xsl:stylesheet>
