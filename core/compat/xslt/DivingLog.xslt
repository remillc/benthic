<!-- SPDX-License-Identifier: GPL-2.0 -->
<!--
  Benthic's copy of Subsurface's xslt/DivingLog.xslt. Loaded in priority over Subsurface's file of the same name
  (core/compat/qthelper_compat.cpp); Subsurface's file is not modified. A change of the Subsurface pin must re-port
  it: compare this file with the pinned xslt/DivingLog.xslt and carry the changes over. Everything is as in Subsurface's
  stylesheet except the dive site (decided 16 December 2026):

  - Subsurface joined Country, City and Place (their Name attributes) with " / " into the dive's one location. The dive
    site is now named after the most specific one: Place, else City, else Country. The country goes to the site's
    taxonomy as the country and the city as the local name (category 5); Place's Lat and Lon go on the site.
  The country list and the taxonomy rules are in benthic-geo.xsl. The sites of a file are given an uuid each (the
  dive's position in the file) and a dive points to its site with divesiteid; read_import_file renumbers the sites
  of a file once it is read, so that those of another file do not meet them, and joins the sites that are the same.
-->
<xsl:stylesheet xmlns:xsl="http://www.w3.org/1999/XSL/Transform" version="1.0">
  <xsl:strip-space elements="*"/>
  <xsl:include href="benthic-geo.xsl"/>
  <xsl:output method="xml" indent="yes"/>

  <xsl:template match="/">
    <divelog program='subsurface-import' version='2'>
      <divesites>
        <xsl:for-each select="/Divinglog/Logbook/Dive">
          <xsl:variable name="name"><xsl:call-template name="bc-dl-name"/></xsl:variable>
          <xsl:if test="$name != '' or Place/Lat != ''">
            <xsl:call-template name="bc-site">
              <xsl:with-param name="uuid" select="position()"/>
              <xsl:with-param name="name" select="$name"/>
              <xsl:with-param name="gps">
                <xsl:if test="Place/Lat != ''">
                  <xsl:value-of select="concat(Place/Lat, ' ', Place/Lon)"/>
                </xsl:if>
              </xsl:with-param>
              <xsl:with-param name="country" select="Country/@Name"/>
              <xsl:with-param name="city" select="City/@Name"/>
            </xsl:call-template>
          </xsl:if>
        </xsl:for-each>
      </divesites>
      <dives>
        <xsl:apply-templates select="/Divinglog/Logbook/Dive"/>
      </dives>
    </divelog>
  </xsl:template>

  <!-- The dive site's name: Place, else City, else Country. -->
  <xsl:template name="bc-dl-name">
    <xsl:choose>
      <xsl:when test="normalize-space(Place/@Name) != ''"><xsl:value-of select="normalize-space(Place/@Name)"/></xsl:when>
      <xsl:when test="normalize-space(City/@Name) != ''"><xsl:value-of select="normalize-space(City/@Name)"/></xsl:when>
      <xsl:otherwise><xsl:value-of select="normalize-space(Country/@Name)"/></xsl:otherwise>
    </xsl:choose>
  </xsl:template>

  <xsl:template match="Dive">
    <dive>
      <xsl:attribute name="number">
	      <xsl:value-of select="Number"/>
      </xsl:attribute>

      <xsl:if test="rating &gt; 0">
        <xsl:attribute name="rating">
          <xsl:value-of select="Rating"/>
        </xsl:attribute>
      </xsl:if>

      <xsl:attribute name="date">
        <xsl:value-of select="Divedate"/>
      </xsl:attribute>

      <xsl:attribute name="time">
        <xsl:value-of select="Entrytime"/>
      </xsl:attribute>

      <xsl:attribute name="duration">
        <xsl:choose>
          <xsl:when test="string-length(Divetime) - string-length(translate(./Divetime, '.', '')) = 1">
            <xsl:value-of select="concat(substring-before(Divetime, '.'), ':', format-number((substring-after(Divetime, '.') * 60 div 100), '00'), ' min')"/>
          </xsl:when>
          <xsl:otherwise>
            <xsl:value-of select="concat(Divetime, ' min')"/>
          </xsl:otherwise>
        </xsl:choose>
      </xsl:attribute>

      <xsl:variable name="site-name"><xsl:call-template name="bc-dl-name"/></xsl:variable>
      <xsl:if test="$site-name != '' or Place/Lat != ''">
        <xsl:attribute name="divesiteid">
          <xsl:value-of select="count(preceding-sibling::Dive) + 1"/>
        </xsl:attribute>
      </xsl:if>

      <depth>
        <xsl:if test="Depth != ''">
          <xsl:attribute name="max">
            <xsl:value-of select="concat(Depth, ' m')"/>
          </xsl:attribute>
        </xsl:if>
        <xsl:if test="DepthAvg != ''">
          <xsl:attribute name="mean">
            <xsl:value-of select="concat(DepthAvg, ' m')"/>
          </xsl:attribute>
        </xsl:if>
      </depth>

      <xsl:if test="Buddy/@Names != ''">
        <buddy>
          <xsl:value-of select="Buddy/@Names"/>
        </buddy>
      </xsl:if>

      <xsl:if test="Divemaster != ''">
        <divemaster>
          <xsl:value-of select="Divemaster"/>
        </divemaster>
      </xsl:if>

      <cylinder>
        <xsl:attribute name="description">
          <xsl:value-of select="Tanktype"/>
        </xsl:attribute>
        <xsl:attribute name="start">
          <xsl:value-of select="PresS"/>
        </xsl:attribute>

        <xsl:attribute name="end">
          <xsl:value-of select="PresE"/>
        </xsl:attribute>

        <xsl:attribute name="size">
          <xsl:choose>
            <xsl:when test="DblTank = 'False'">
              <xsl:value-of select="Tanksize"/>
            </xsl:when>
            <xsl:otherwise>
              <xsl:value-of select="format-number(Tanksize * 2, '#.##')"/>
            </xsl:otherwise>
          </xsl:choose>
        </xsl:attribute>

        <xsl:if test="O2 != ''">
          <xsl:attribute name="o2">
            <xsl:value-of select="concat(O2, '%')"/>
          </xsl:attribute>
        </xsl:if>

        <xsl:if test="Gas != '' and substring-after(substring-before(Gas, ')'), 'O2=') != ''">
          <xsl:attribute name="o2">
            <xsl:value-of select="substring-after(substring-before(Gas, ')'), 'O2=')"/>
          </xsl:attribute>
        </xsl:if>

        <xsl:if test="He != ''">
          <xsl:attribute name="he">
            <xsl:value-of select="concat(He, '%')"/>
          </xsl:attribute>
        </xsl:if>
      </cylinder>

      <temperature>
        <xsl:if test="Airtemp != ''">
          <xsl:attribute name="air">
            <xsl:value-of select="concat(Airtemp, ' C')"/>
          </xsl:attribute>
        </xsl:if>
        <xsl:if test="Watertemp != ''">
          <xsl:attribute name="water">
            <xsl:value-of select="concat(Watertemp, ' C')"/>
          </xsl:attribute>
        </xsl:if>
      </temperature>

      <suit>
        <xsl:value-of select="Divesuit"/>
      </suit>

      <xsl:if test="Weight != ''">
        <weightsystem>
          <!-- Is weight always in kilograms? -->
          <xsl:attribute name="weight">
            <xsl:value-of select="concat(Weight, ' kg')"/>
          </xsl:attribute>
          <xsl:attribute name="description">
            <xsl:value-of select="'unknown'"/>
          </xsl:attribute>
        </weightsystem>
      </xsl:if>

      <notes>
        <xsl:value-of select="Comments"/>
      </notes>

      <!-- Trying to detect if depth samples are in Imperial or Metric
           units. This is based on an assumption that maximum depth of
           a dive is recorded in metric and if samples contain bigger
	   values, they must be imperial. However, we double the depth
	   for the test in some cases the maximum sample depth might be
	   a bit more than what is recorded as maximum depth for the
	   dive.
           -->

      <xsl:variable name="max">
        <xsl:for-each select="Profile/P/Depth">
          <xsl:sort select="." data-type="number" order="descending"/>
          <xsl:if test="position() = 1"><xsl:value-of select="."/></xsl:if>
        </xsl:for-each>
      </xsl:variable>

      <xsl:variable name="depthUnit">
        <xsl:choose>
          <xsl:when test="$max &gt; Depth * 2 + 1">
            <xsl:value-of select="'imperial'"/>
          </xsl:when>
          <xsl:otherwise>
            <xsl:value-of select="'metric'"/>
          </xsl:otherwise>
        </xsl:choose>
      </xsl:variable>

      <divecomputer>
        <xsl:if test="Computer != ''">
          <xsl:attribute name="model">
	    <xsl:value-of select="Computer"/>
          </xsl:attribute>
	</xsl:if>

      <xsl:for-each select="Profile/P">
        <sample>
          <xsl:attribute name="time">
            <xsl:value-of select="concat(floor(number(./@Time) div 60), ':', format-number(floor(number(./@Time) mod 60), '00'), ' min')"/>
          </xsl:attribute>
          <!-- This looks like pure guess work to figure out the unit -->
          <xsl:if test="Temp != ''">
            <xsl:attribute name="temp">
              <xsl:choose>
                <xsl:when test="Temp &gt; 32">
                  <xsl:value-of select="concat(format-number((Temp - 32) * 5 div 9, '0.0'), ' C')"/>
                </xsl:when>
                <xsl:otherwise>
                  <xsl:value-of select="concat(Temp, ' C')"/>
                </xsl:otherwise>
              </xsl:choose>
            </xsl:attribute>
          </xsl:if>
          <!-- How does this pressure information work? How do we know
               which pressure information is in use?
               Until further information, just grab "randomly" the first
               pressure reading -->
          <xsl:attribute name="pressure">
            <xsl:choose>
              <xsl:when test="$depthUnit = 'imperial'">
                <xsl:value-of select="concat(format-number((Press1 div 14.5037738007), '#.##'), ' bar')"/>
              </xsl:when>
              <xsl:otherwise>
                <xsl:value-of select="Press1"/>
              </xsl:otherwise>
            </xsl:choose>
          </xsl:attribute>
          <xsl:attribute name="depth">
            <xsl:call-template name="depthConvert">
              <xsl:with-param name="depth">
                <xsl:value-of select="Depth"/>
              </xsl:with-param>
              <xsl:with-param name="depthUnit">
                <xsl:value-of select="$depthUnit"/>
              </xsl:with-param>
            </xsl:call-template>
          </xsl:attribute>
        </sample>
      </xsl:for-each>

      </divecomputer>


    </dive>
  </xsl:template>

  <!-- convert depth to meters -->
  <xsl:template name="depthConvert">
    <xsl:param name="depth"/>
    <xsl:param name="depthUnit"/>

    <xsl:if test="$depth != ''">
      <xsl:choose>
        <xsl:when test="$depthUnit = 'imperial'">
          <xsl:value-of select="concat(format-number($depth div 3.2808, '##.#'), ' m')"/>
        </xsl:when>
        <xsl:otherwise>
          <xsl:value-of select="concat($depth, ' m')"/>
        </xsl:otherwise>
      </xsl:choose>
    </xsl:if>
  </xsl:template>
  <!-- end convert depth -->

</xsl:stylesheet>
