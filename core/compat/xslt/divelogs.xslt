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

  The list $countries is "|name=Canonical English name|...", names in lower case (the search lower-cases the field with
  translate(), XSLT 1.0). It comes from the country names of core/data/regions.txt (English and French), plus the
  German, Spanish and other names and short forms divers type ("usa", "deutschland", "méxico").
-->
<xsl:stylesheet xmlns:xsl="http://www.w3.org/1999/XSL/Transform" version="1.0">
  <xsl:strip-space elements="*"/>
  <xsl:output method="xml" indent="yes" encoding="utf-8"/>

  <xsl:variable name="upper" select="'ABCDEFGHIJKLMNOPQRSTUVWXYZÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÑÒÓÔÕÖØÙÚÛÜÝ'"/>
  <xsl:variable name="lower" select="'abcdefghijklmnopqrstuvwxyzàáâãäåæçèéêëìíîïñòóôõöøùúûüý'"/>
  <!-- Apostrophes are removed before the search (the list has none), so that "Côte d'Ivoire" is found in any spelling. -->
  <xsl:variable name="quotes">'’</xsl:variable>
  <xsl:variable name="countries" select="'|indonesia=Indonesia|indonésie=Indonesia|malaysia=Malaysia|malaisie=Malaysia|chile=Chile|chili=Chile|bolivia=Bolivia|bolivie=Bolivia|peru=Peru|pérou=Peru|argentina=Argentina|argentine=Argentina|cyprus=Cyprus|chypre=Cyprus|india=India|inde=India|china=China|chine=China|israel=Israel|israël=Israel|palestine=Palestine|lebanon=Lebanon|liban=Lebanon|ethiopia=Ethiopia|éthiopie=Ethiopia|south sudan=South Sudan|soudan du sud=South Sudan|somalia=Somalia|somalie=Somalia|kenya=Kenya|malawi=Malawi|tanzania=Tanzania|tanzanie=Tanzania|syria=Syria|syrie=Syria|france=France|suriname=Suriname|guyana=Guyana|south korea=South Korea|corée du sud=South Korea|north korea=North Korea|corée du nord=North Korea|morocco=Morocco|maroc=Morocco|western sahara=Western Sahara|sahara occidental=Western Sahara|costa rica=Costa Rica|nicaragua=Nicaragua|republic of the congo=Republic of the Congo|république du congo=Republic of the Congo|democratic republic of the congo=Democratic Republic of the Congo|république démocratique du congo=Democratic Republic of the Congo|bhutan=Bhutan|bhoutan=Bhutan|ukraine=Ukraine|belarus=Belarus|biélorussie=Belarus|namibia=Namibia|namibie=Namibia|south africa=South Africa|afrique du sud=South Africa|saint martin=Saint Martin|saint-martin=Saint Martin|sint maarten=Sint Maarten|oman=Oman|uzbekistan=Uzbekistan|ouzbékistan=Uzbekistan|kazakhstan=Kazakhstan|tajikistan=Tajikistan|tadjikistan=Tajikistan|lithuania=Lithuania|lituanie=Lithuania|brazil=Brazil|brésil=Brazil|uruguay=Uruguay|mongolia=Mongolia|mongolie=Mongolia|russia=Russia|russie=Russia|czech republic=Czech Republic|tchéquie=Czech Republic|germany=Germany|allemagne=Germany|estonia=Estonia|estonie=Estonia|latvia=Latvia|lettonie=Latvia|norway=Norway|norvège=Norway|sweden=Sweden|suède=Sweden|finland=Finland|finlande=Finland|vietnam=Vietnam|viêt nam=Vietnam|cambodia=Cambodia|cambodge=Cambodia|luxembourg=Luxembourg|united arab emirates=United Arab Emirates|émirats arabes unis=United Arab Emirates|belgium=Belgium|belgique=Belgium|georgia=Georgia|géorgie=Georgia|north macedonia=North Macedonia|macédoine du nord=North Macedonia|albania=Albania|albanie=Albania|azerbaijan=Azerbaijan|azerbaïdjan=Azerbaijan|kosovo=Kosovo|turkey=Turkey|turquie=Turkey|spain=Spain|espagne=Spain|laos=Laos|kyrgyzstan=Kyrgyzstan|kirghizistan=Kyrgyzstan|armenia=Armenia|arménie=Armenia|denmark=Denmark|danemark=Denmark|libya=Libya|libye=Libya|tunisia=Tunisia|tunisie=Tunisia|romania=Romania|roumanie=Romania|hungary=Hungary|hongrie=Hungary|slovakia=Slovakia|slovaquie=Slovakia|poland=Poland|pologne=Poland|ireland=Ireland|irlande=Ireland|united kingdom=United Kingdom|royaume-uni=United Kingdom|greece=Greece|grèce=Greece|zambia=Zambia|zambie=Zambia|sierra leone=Sierra Leone|guinea=Guinea|guinée=Guinea|liberia=Liberia|central african republic=Central African Republic|république centrafricaine=Central African Republic|sudan=Sudan|soudan=Sudan|djibouti=Djibouti|eritrea=Eritrea|érythrée=Eritrea|austria=Austria|autriche=Austria|iraq=Iraq|irak=Iraq|italy=Italy|italie=Italy|switzerland=Switzerland|suisse=Switzerland|iran=Iran|netherlands=Netherlands|pays-bas=Netherlands|liechtenstein=Liechtenstein|ivory coast=Ivory Coast|côte divoire=Ivory Coast|serbia=Serbia|serbie=Serbia|mali=Mali|senegal=Senegal|sénégal=Senegal|nigeria=Nigeria|benin=Benin|bénin=Benin|angola=Angola|croatia=Croatia|croatie=Croatia|slovenia=Slovenia|slovénie=Slovenia|qatar=Qatar|saudi arabia=Saudi Arabia|arabie saoudite=Saudi Arabia|botswana=Botswana|zimbabwe=Zimbabwe|pakistan=Pakistan|bulgaria=Bulgaria|bulgarie=Bulgaria|thailand=Thailand|thaïlande=Thailand|san marino=San Marino|saint-marin=San Marino|haiti=Haiti|haïti=Haiti|dominican republic=Dominican Republic|république dominicaine=Dominican Republic|chad=Chad|tchad=Chad|kuwait=Kuwait|koweït=Kuwait|el salvador=El Salvador|salvador=El Salvador|guatemala=Guatemala|east timor=East Timor|timor oriental=East Timor|brunei=Brunei|monaco=Monaco|algeria=Algeria|algérie=Algeria|mozambique=Mozambique|eswatini=Eswatini|burundi=Burundi|rwanda=Rwanda|myanmar=Myanmar|birmanie=Myanmar|bangladesh=Bangladesh|andorra=Andorra|andorre=Andorra|afghanistan=Afghanistan|montenegro=Montenegro|monténégro=Montenegro|bosnia and herzegovina=Bosnia and Herzegovina|bosnie-herzégovine=Bosnia and Herzegovina|uganda=Uganda|ouganda=Uganda|cuba=Cuba|honduras=Honduras|ecuador=Ecuador|équateur=Ecuador|colombia=Colombia|colombie=Colombia|paraguay=Paraguay|portugal=Portugal|moldova=Moldova|moldavie=Moldova|turkmenistan=Turkmenistan|turkménistan=Turkmenistan|jordan=Jordan|jordanie=Jordan|nepal=Nepal|népal=Nepal|lesotho=Lesotho|cameroon=Cameroon|cameroun=Cameroon|gabon=Gabon|niger=Niger|burkina faso=Burkina Faso|togo=Togo|ghana=Ghana|guinea-bissau=Guinea-Bissau|guinée-bissau=Guinea-Bissau|gibraltar=Gibraltar|united states=United States|états-unis=United States|canada=Canada|mexico=Mexico|mexique=Mexico|belize=Belize|panama=Panama|venezuela=Venezuela|papua new guinea=Papua New Guinea|papouasie-nouvelle-guinée=Papua New Guinea|egypt=Egypt|égypte=Egypt|yemen=Yemen|yémen=Yemen|mauritania=Mauritania|mauritanie=Mauritania|equatorial guinea=Equatorial Guinea|guinée équatoriale=Equatorial Guinea|the gambia=The Gambia|gambie=The Gambia|hong kong=Hong Kong|vatican city=Vatican City|cité du vatican=Vatican City|turkish republic of northern cyprus=Turkish Republic of Northern Cyprus|chypre du nord=Turkish Republic of Northern Cyprus|antarctica=Antarctica|antarctique=Antarctica|australia=Australia|australie=Australia|greenland=Greenland|groenland=Greenland|fiji=Fiji|fidji=Fiji|new zealand=New Zealand|nouvelle-zélande=New Zealand|new caledonia=New Caledonia|nouvelle-calédonie=New Caledonia|madagascar=Madagascar|philippines=Philippines|sri lanka=Sri Lanka|curaçao=Curaçao|aruba=Aruba|the bahamas=The Bahamas|bahamas=The Bahamas|turks and caicos islands=Turks and Caicos Islands|îles turques-et-caïques=Turks and Caicos Islands|taiwan=Taiwan|taïwan=Taiwan|japan=Japan|japon=Japan|saint pierre and miquelon=Saint Pierre and Miquelon|saint-pierre-et-miquelon=Saint Pierre and Miquelon|iceland=Iceland|islande=Iceland|pitcairn islands=Pitcairn Islands|iles pitcairn=Pitcairn Islands|french polynesia=French Polynesia|polynésie française=French Polynesia|french southern and antarctic lands=French Southern and Antarctic Lands|terres australes et antarctiques françaises=French Southern and Antarctic Lands|seychelles=Seychelles|kiribati=Kiribati|marshall islands=Marshall Islands|îles marshall=Marshall Islands|trinidad and tobago=Trinidad and Tobago|trinité-et-tobago=Trinidad and Tobago|grenada=Grenada|grenade=Grenada|saint vincent and the grenadines=Saint Vincent and the Grenadines|saint-vincent-et-les-grenadines=Saint Vincent and the Grenadines|barbados=Barbados|barbade=Barbados|saint lucia=Saint Lucia|sainte-lucie=Saint Lucia|dominica=Dominica|dominique=Dominica|montserrat=Montserrat|antigua and barbuda=Antigua and Barbuda|antigua-et-barbuda=Antigua and Barbuda|saint kitts and nevis=Saint Kitts and Nevis|saint-christophe-et-niévès=Saint Kitts and Nevis|united states virgin islands=United States Virgin Islands|îles vierges des états-unis=United States Virgin Islands|saint barthélemy=Saint Barthélemy|saint-barthélemy=Saint Barthélemy|puerto rico=Puerto Rico|porto rico=Puerto Rico|anguilla=Anguilla|british virgin islands=British Virgin Islands|îles vierges britanniques=British Virgin Islands|jamaica=Jamaica|jamaïque=Jamaica|cayman islands=Cayman Islands|îles caïmans=Cayman Islands|bermuda=Bermuda|bermudes=Bermuda|heard island and mcdonald islands=Heard Island and McDonald Islands|îles heard-et-macdonald=Heard Island and McDonald Islands|saint helena=Saint Helena|sainte-hélène=Saint Helena|mauritius=Mauritius|maurice=Mauritius|comoros=Comoros|comores=Comoros|são tomé and príncipe=São Tomé and Príncipe|sao tomé-et-principe=São Tomé and Príncipe|cape verde=Cape Verde|cap-vert=Cape Verde|malta=Malta|malte=Malta|jersey=Jersey|guernsey=Guernsey|guernesey=Guernsey|isle of man=Isle of Man|île de man=Isle of Man|åland=Åland|faroe islands=Faroe Islands|îles féroé=Faroe Islands|british indian ocean territory=British Indian Ocean Territory|territoire britannique de locéan indien=British Indian Ocean Territory|singapore=Singapore|singapour=Singapore|norfolk island=Norfolk Island|île norfolk=Norfolk Island|cook islands=Cook Islands|îles cook=Cook Islands|tonga=Tonga|wallis and futuna=Wallis and Futuna|wallis-et-futuna=Wallis and Futuna|samoa=Samoa|solomon islands=Solomon Islands|îles salomon=Solomon Islands|tuvalu=Tuvalu|maldives=Maldives|nauru=Nauru|federated states of micronesia=Federated States of Micronesia|états fédérés de micronésie=Federated States of Micronesia|south georgia and the south sandwich islands=South Georgia and the South Sandwich Islands|géorgie du sud-et-les îles sandwich du sud=South Georgia and the South Sandwich Islands|falkland islands=Falkland Islands|îles malouines=Falkland Islands|vanuatu=Vanuatu|niue=Niue|american samoa=American Samoa|samoa américaines=American Samoa|palau=Palau|palaos=Palau|guam=Guam|northern mariana islands=Northern Mariana Islands|îles mariannes du nord=Northern Mariana Islands|bahrain=Bahrain|bahreïn=Bahrain|clipperton island=Clipperton Island|île clipperton=Clipperton Island|macau=Macau|macao=Macau|usa=United States|us=United States|u.s.a.=United States|u.s.=United States|united states of america=United States|vereinigte staaten=United States|vereinigte staaten von amerika=United States|estados unidos=United States|ee.uu.=United States|ee. uu.=United States|eeuu=United States|états-unis damérique=United States|verenigde staten=United States|stati uniti=United States|uk=United Kingdom|u.k.=United Kingdom|great britain=United Kingdom|grossbritannien=United Kingdom|großbritannien=United Kingdom|vereinigtes königreich=United Kingdom|reino unido=United Kingdom|gran bretaña=United Kingdom|england=United Kingdom|scotland=United Kingdom|wales=United Kingdom|northern ireland=United Kingdom|angleterre=United Kingdom|ecosse=United Kingdom|écosse=United Kingdom|deutschland=Germany|alemania=Germany|duitsland=Germany|germania=Germany|spanien=Spain|españa=Spain|espana=Spain|spanje=Spain|spagna=Spain|frankreich=France|francia=France|frankrijk=France|italien=Italy|italia=Italy|niederlande=Netherlands|holland=Netherlands|países bajos=Netherlands|paises bajos=Netherlands|nederland=Netherlands|the netherlands=Netherlands|schweiz=Switzerland|suiza=Switzerland|svizzera=Switzerland|zwitserland=Switzerland|österreich=Austria|osterreich=Austria|belgien=Belgium|bélgica=Belgium|belgica=Belgium|belgië=Belgium|belgie=Belgium|griechenland=Greece|grecia=Greece|griekenland=Greece|türkei=Turkey|turkei=Turkey|turquía=Turkey|turquia=Turkey|türkiye=Turkey|turkiye=Turkey|kroatien=Croatia|croacia=Croatia|kroatië=Croatia|hrvatska=Croatia|ägypten=Egypt|agypten=Egypt|egipto=Egypt|egypten=Egypt|mexiko=Mexico|méxico=Mexico|messico=Mexico|brasilien=Brazil|brasil=Brazil|brasile=Brazil|argentinien=Argentina|philippinen=Philippines|filipinas=Philippines|the philippines=Philippines|tailandia=Thailand|thailandia=Thailand|indonesien=Indonesia|indonesië=Indonesia|malasia=Malaysia|malediven=Maldives|maldivas=Maldives|australien=Australia|australië=Australia|neuseeland=New Zealand|nueva zelanda=New Zealand|nieuw-zeeland=New Zealand|japón=Japan|giappone=Japan|volksrepublik china=China|republic of china=China|südkorea=South Korea|sudkorea=South Korea|corea del sur=South Korea|korea=South Korea|republic of korea=South Korea|nordkorea=North Korea|corea del norte=North Korea|indien=India|russland=Russia|rusia=Russia|russian federation=Russia|schweden=Sweden|suecia=Sweden|norwegen=Norway|noruega=Norway|dänemark=Denmark|dinamarca=Denmark|finnland=Finland|finlandia=Finland|polen=Poland|polonia=Poland|czechia=Czech Republic|tschechien=Czech Republic|república checa=Czech Republic|republica checa=Czech Republic|česko=Czech Republic|ungarn=Hungary|hungría=Hungary|hungria=Hungary|irland=Ireland|irlanda=Ireland|zypern=Cyprus|chipre=Cyprus|island=Iceland|islandia=Iceland|kanada=Canada|canadá=Canada|jamaika=Jamaica|die bahamas=The Bahamas|dominikanische republik=Dominican Republic|república dominicana=Dominican Republic|republica dominicana=Dominican Republic|panamá=Panama|kolumbien=Colombia|perú=Peru|belice=Belize|haití=Haiti|südafrika=South Africa|sudafrika=South Africa|sudáfrica=South Africa|sudafrica=South Africa|zuid-afrika=South Africa|marokko=Morocco|marruecos=Morocco|tunesien=Tunisia|túnez=Tunisia|tunez=Tunisia|kenia=Kenya|tansania=Tanzania|mosambik=Mozambique|mauricio=Mauritius|seychellen=Seychelles|sudán=Sudan|äthiopien=Ethiopia|etiopía=Ethiopia|jordanien=Jordan|jordania=Jordan|omán=Oman|uae=United Arab Emirates|u.a.e.=United Arab Emirates|vereinigte arabische emirate=United Arab Emirates|emiratos árabes unidos=United Arab Emirates|emiratos arabes unidos=United Arab Emirates|saudi-arabien=Saudi Arabia|arabia saudita=Saudi Arabia|arabia saudí=Saudi Arabia|katar=Qatar|bahrein=Bahrain|baréin=Bahrain|libanon=Lebanon|líbano=Lebanon|irán=Iran|viet nam=Vietnam|kambodscha=Cambodia|camboya=Cambodia|burma=Myanmar|birmania=Myanmar|singapur=Singapore|papua-neuguinea=Papua New Guinea|papúa nueva guinea=Papua New Guinea|papua nueva guinea=Papua New Guinea|fidschi=Fiji|französisch-polynesien=French Polynesia|polinesia francesa=French Polynesia|tahiti=French Polynesia|neukaledonien=New Caledonia|nueva caledonia=New Caledonia|salomonen=Solomon Islands|islas salomón=Solomon Islands|cookinseln=Cook Islands|islas cook=Cook Islands|micronesia=Federated States of Micronesia|mikronesien=Federated States of Micronesia|marshallinseln=Marshall Islands|islas marshall=Marshall Islands|kap verde=Cape Verde|cabo verde=Cape Verde|elfenbeinküste=Ivory Coast|costa de marfil=Ivory Coast|cote divoire=Ivory Coast|dr kongo=Democratic Republic of the Congo|demokratische republik kongo=Democratic Republic of the Congo|república democrática del congo=Democratic Republic of the Congo|kongo=Republic of the Congo|congo=Republic of the Congo|kaimaninseln=Cayman Islands|islas caimán=Cayman Islands|islas caiman=Cayman Islands|britische jungferninseln=British Virgin Islands|islas vírgenes británicas=British Virgin Islands|us virgin islands=United States Virgin Islands|amerikanische jungferninseln=United States Virgin Islands|islas vírgenes de los estados unidos=United States Virgin Islands|turks- und caicosinseln=Turks and Caicos Islands|islas turcas y caicos=Turks and Caicos Islands|curacao=Curaçao|bermudas=Bermuda|trinidad und tobago=Trinidad and Tobago|trinidad y tobago=Trinidad and Tobago|st. lucia=Saint Lucia|st lucia=Saint Lucia|santa lucía=Saint Lucia|st. vincent=Saint Vincent and the Grenadines|st vincent=Saint Vincent and the Grenadines|san vicente y las granadinas=Saint Vincent and the Grenadines|granada=Grenada|antigua und barbuda=Antigua and Barbuda|antigua y barbuda=Antigua and Barbuda|st. kitts und nevis=Saint Kitts and Nevis|san cristóbal y nieves=Saint Kitts and Nevis|st. martin=Saint Martin|san martín=Saint Martin|st. barthélemy=Saint Barthélemy|st. barths=Saint Barthélemy|saint barths=Saint Barthélemy|san bartolomé=Saint Barthélemy|slowenien=Slovenia|eslovenia=Slovenia|albanien=Albania|bosnien und herzegowina=Bosnia and Herzegovina|bosnia y herzegovina=Bosnia and Herzegovina|bosnia=Bosnia and Herzegovina|nordmazedonien=North Macedonia|macedonia=North Macedonia|mazedonien=North Macedonia|macedonia del norte=North Macedonia|bulgarien=Bulgaria|rumänien=Romania|rumania=Romania|rumanía=Romania|serbien=Serbia|estland=Estonia|lettland=Latvia|letonia=Latvia|litauen=Lithuania|lituania=Lithuania|ukraina=Ukraine|luxemburg=Luxembourg|mónaco=Monaco|färöer=Faroe Islands|islas feroe=Faroe Islands|grönland=Greenland|groenlandia=Greenland|falklandinseln=Falkland Islands|islas malvinas=Falkland Islands|malvinas=Falkland Islands|antarktis=Antarctica|antártida=Antarctica|nördliche marianen=Northern Mariana Islands|islas marianas del norte=Northern Mariana Islands|insel man=Isle of Man|isla de man=Isle of Man|'"/>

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
                  <xsl:variable name="lc" select="translate($place, concat($upper, $quotes), $lower)"/>
                  <xsl:variable name="country">
                    <xsl:if test="not(contains($lc, '|')) and not(contains($lc, '='))">
                      <xsl:value-of select="substring-before(substring-after($countries, concat('|', $lc, '=')), '|')"/>
                    </xsl:if>
                  </xsl:variable>
                  <geo>
                    <xsl:attribute name="cat">
                      <xsl:choose>
                        <xsl:when test="$country != ''">2</xsl:when>
                        <xsl:otherwise>3</xsl:otherwise>
                      </xsl:choose>
                    </xsl:attribute>
                    <xsl:attribute name="origin">2</xsl:attribute>
                    <xsl:attribute name="value">
                      <xsl:choose>
                        <xsl:when test="$country != ''">
                          <xsl:value-of select="$country"/>
                        </xsl:when>
                        <xsl:otherwise>
                          <xsl:value-of select="$place"/>
                        </xsl:otherwise>
                      </xsl:choose>
                    </xsl:attribute>
                  </geo>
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
