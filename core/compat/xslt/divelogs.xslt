<?xml version="1.0"?>
<!-- SPDX-License-Identifier: GPL-2.0 -->
<!--
  Benthic's copy of Subsurface's xslt/divelogs.xslt (the divelogs.de import: files with a DIVELOGSDATA root).
  Loaded in priority over Subsurface's file of the same name (core/compat/qthelper_compat.cpp); Subsurface's file is
  not modified. Everything is as in Subsurface's stylesheet except the dive site (decided 16 December 2026):

  - Subsurface joins divelogs.de's two fields LOCATION and SITE into the dive's one location with " / ", so a dive was
    given the site "Mexico / Nohoch Nah Chich". Here the dive site is named after SITE alone (LOCATION when SITE is
    empty), with GPS (LAT, LNG) on the site.
  - LOCATION goes to the site's taxonomy (Subsurface's geo taxonomy, core/taxonomy.h): the country (category 2) when it
    is the name of a country (English, French, German or Spanish names and common short forms, any case), otherwise the
    first administrative level (category 3, "State"). The origin is 2 (GEOMANUAL: a value the diver typed, which no
    geocoding lookup replaces).
  - So the output has a <divesites> section and the dive points to its site with divesiteid, instead of <location>. A
    divelogs.de archive has one file per dive, and every file is read into the same log, so the site's uuid must be
    different for every file: it is the dive's DIVELOGSID (digits read as hexadecimal by the parser). The sites of
    several dives that are the same (name, GPS) are joined when the dives are added to a logbook
    (divelog::add_imported_dives). Without a usable DIVELOGSID the dive keeps Subsurface's way (a <location> and a
    <gps>), with the site's name only.

  The country list and the taxonomy rules are in benthic-geo.xsl, shared with Benthic's other import stylesheets.
-->
<xsl:stylesheet xmlns:xsl="http://www.w3.org/1999/XSL/Transform" version="1.0">
  <xsl:strip-space elements="*"/>
  <xsl:include href="benthic-geo.xsl"/>
  <xsl:output method="xml" indent="yes" encoding="utf-8"/>

  <!-- The dive site's uuid: DIVELOGSID when it is 1 to 8 digits, else empty. -->
  <xsl:template name="site-id">
    <xsl:variable name="id" select="normalize-space(DIVELOGSID)"/>
    <xsl:if test="$id != '' and string-length($id) &lt;= 8 and translate($id, '0123456789', '') = '' and number($id) &gt; 0">
      <xsl:value-of select="$id"/>
    </xsl:if>
  </xsl:template>

  <!-- The dive site's name: SITE, else LOCATION. -->
  <xsl:template name="site-name">
    <xsl:choose>
      <xsl:when test="normalize-space(SITE) != ''">
        <xsl:value-of select="normalize-space(SITE)"/>
      </xsl:when>
      <xsl:otherwise>
        <xsl:value-of select="normalize-space(LOCATION)"/>
      </xsl:otherwise>
    </xsl:choose>
  </xsl:template>

  <xsl:template match="/">
    <divelog program='subsurface-import' version='2'>
      <xsl:variable name="id">
        <xsl:for-each select="DIVELOGSDATA">
          <xsl:call-template name="site-id"/>
        </xsl:for-each>
      </xsl:variable>
      <xsl:if test="$id != ''">
        <xsl:for-each select="DIVELOGSDATA">
          <xsl:variable name="name">
            <xsl:call-template name="site-name"/>
          </xsl:variable>
          <xsl:if test="$name != '' or LAT != ''">
            <divesites>
              <site>
                <xsl:attribute name="uuid">
                  <xsl:value-of select="$id"/>
                </xsl:attribute>
                <xsl:attribute name="name">
                  <xsl:value-of select="$name"/>
                </xsl:attribute>
                <xsl:if test="LAT != ''">
                  <xsl:attribute name="gps">
                    <xsl:value-of select="concat(LAT, ' ', LNG)"/>
                  </xsl:attribute>
                </xsl:if>
                <xsl:variable name="place" select="normalize-space(LOCATION)"/>
                <xsl:if test="$place != ''">
                  <xsl:call-template name="bc-geo">
                    <xsl:with-param name="place" select="$place"/>
                  </xsl:call-template>
                </xsl:if>
              </site>
            </divesites>
          </xsl:if>
        </xsl:for-each>
      </xsl:if>
      <dives>
        <xsl:apply-templates select="DIVELOGSDATA"/>
      </dives>
    </divelog>
  </xsl:template>

  <xsl:template match="*">
    <xsl:variable name="delta">
      <xsl:value-of select="SAMPLEINTERVAL"/>
    </xsl:variable>
    <xsl:variable name="id">
      <xsl:call-template name="site-id"/>
    </xsl:variable>
    <xsl:variable name="name">
      <xsl:call-template name="site-name"/>
    </xsl:variable>
    <dive>
      <xsl:attribute name="number">
        <xsl:value-of select="DIVELOGSDIVENUMBER"/>
      </xsl:attribute>
      <xsl:attribute name="date">
        <xsl:value-of select="DATE"/>
      </xsl:attribute>
      <xsl:attribute name="time">
        <xsl:value-of select="TIME"/>
      </xsl:attribute>
      <xsl:if test="DIVETIMESEC != ''">
        <xsl:attribute name="duration">
          <xsl:value-of select="concat(floor(number(DIVETIMESEC) div 60), ':', format-number(floor(number(DIVETIMESEC) mod 60), '00'), ' min')"/>
        </xsl:attribute>
    </xsl:if>
      <xsl:if test="$id != '' and ($name != '' or LAT != '')">
        <xsl:attribute name="divesiteid">
          <xsl:value-of select="$id"/>
        </xsl:attribute>
      </xsl:if>

      <depth>
        <xsl:if test="MAXDEPTH != ''">
          <xsl:attribute name="max">
            <xsl:value-of select="concat(MAXDEPTH, ' m')"/>
          </xsl:attribute>
        </xsl:if>
        <xsl:if test="MEANDEPTH != ''">
          <xsl:attribute name="mean">
            <xsl:value-of select="concat(MEANDEPTH, ' m')"/>
          </xsl:attribute>
        </xsl:if>
      </depth>
      <!-- Benthic: a dive without a usable DIVELOGSID keeps Subsurface's way, with the site's name only. -->
      <xsl:if test="$id = '' and $name != ''">
        <location>
          <xsl:value-of select="$name"/>
        </location>
      </xsl:if>

      <!-- WEATHER, WATERVIZIBILITY, BOATNAME -->

      <xsl:if test="$id = '' and LAT != ''">
        <gps>
          <xsl:value-of select="concat(LAT, ' ', LNG)"/>
        </gps>
      </xsl:if>

      <temperature>
        <xsl:if test="AIRTEMP != ''">
          <xsl:attribute name="air">
            <xsl:value-of select="AIRTEMP"/>
          </xsl:attribute>
        </xsl:if>
        <xsl:if test="WATERTEMPMAXDEPTH != ''">
          <xsl:attribute name="water">
            <xsl:value-of select="WATERTEMPMAXDEPTH"/>
          </xsl:attribute>
        </xsl:if>
      </temperature>

      <buddy>
        <xsl:value-of select="PARTNER"/>
      </buddy>

      <cylinder>
        <xsl:attribute name="o2">
          <xsl:value-of select="O2PCT"/>
        </xsl:attribute>
        <xsl:if test="HEPCT != ''">
          <xsl:attribute name="he">
            <xsl:value-of select="HEPCT"/>
          </xsl:attribute>
        </xsl:if>
        <xsl:attribute name="start">
          <xsl:value-of select="CYLINDERSTARTPRESSURE"/>
        </xsl:attribute>
        <xsl:attribute name="end">
          <xsl:value-of select="CYLINDERENDPRESSURE"/>
        </xsl:attribute>
        <xsl:if test="CYLINDERSIZE != ''">
          <xsl:attribute name="size">
	    <xsl:value-of select="format-number(CYLINDERSIZE + CYLINDERSIZE * DBLTANK, '#.##')"/>
          </xsl:attribute>
        </xsl:if>
        <xsl:if test="WORKINGPRESSURE &gt; 0">
          <xsl:attribute name="workpressure">
            <xsl:value-of select="WORKINGPRESSURE"/>
          </xsl:attribute>
        </xsl:if>
        <xsl:attribute name="description">
          <xsl:value-of select="CYLINDERDESCRIPTION"/>
        </xsl:attribute>
      </cylinder>

      <xsl:for-each select="ADDITIONALTANKS/TANK">
        <cylinder>
          <xsl:attribute name="o2">
            <xsl:value-of select="O2PCT"/>
          </xsl:attribute>
          <xsl:if test="HEPCT != ''">
            <xsl:attribute name="he">
              <xsl:value-of select="HEPCT"/>
            </xsl:attribute>
          </xsl:if>
          <xsl:attribute name="start">
            <xsl:value-of select="CYLINDERSTARTPRESSURE"/>
          </xsl:attribute>
          <xsl:attribute name="end">
            <xsl:value-of select="CYLINDERENDPRESSURE"/>
          </xsl:attribute>
          <xsl:if test="CYLINDERSIZE != ''">
            <xsl:attribute name="size">
              <xsl:value-of select="format-number(CYLINDERSIZE + CYLINDERSIZE * DBLTANK, '#.##')"/>
            </xsl:attribute>
          </xsl:if>
          <xsl:if test="WORKINGPRESSURE &gt; 0">
            <xsl:attribute name="workpressure">
              <xsl:value-of select="WORKINGPRESSURE"/>
            </xsl:attribute>
          </xsl:if>
          <xsl:attribute name="description">
            <xsl:value-of select="CYLINDERDESCRIPTION"/>
          </xsl:attribute>
        </cylinder>
      </xsl:for-each>

      <xsl:if test="WEIGHT != ''">
        <weightsystem>
          <xsl:attribute name="description">
            <xsl:value-of select="'unknown'"/>
          </xsl:attribute>
          <xsl:attribute name="weight">
            <xsl:value-of select="concat(WEIGHT, ' kg')"/>
          </xsl:attribute>
        </weightsystem>
      </xsl:if>

      <notes>
        <xsl:value-of select="LOGNOTES"/>
      </notes>

      <xsl:for-each select="SAMPLE/DEPTH">
        <sample>
          <xsl:variable name="timeSec" select="(position() - 1) * $delta"/>
          <xsl:attribute name="time">
            <xsl:value-of select="concat(floor($timeSec div 60), ':',
              format-number(floor($timeSec mod 60), '00'), ' min')"/>
          </xsl:attribute>
          <xsl:attribute name="depth">
            <xsl:value-of select="concat(., ' m')"/>
          </xsl:attribute>
	  <xsl:if test="../TEMP != ''">
            <xsl:attribute name="temp">
              <xsl:value-of select="../TEMP"/>
            </xsl:attribute>
          </xsl:if>
        </sample>
      </xsl:for-each>

      <xsl:for-each select="PICTURES/PICTURE">
        <picture>
          <xsl:attribute name="filename">
            <xsl:value-of select="concat('https://divelogs.de', @path, .)"/>
          </xsl:attribute>
        </picture>
      </xsl:for-each>
    </dive>
  </xsl:template>
</xsl:stylesheet>
