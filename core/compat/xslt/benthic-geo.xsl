<?xml version="1.0"?>
<!-- SPDX-License-Identifier: GPL-2.0 -->
<!--
  Benthic's shared part of its import stylesheets that name a dive site after its most specific field and put the
  broader place fields (country, region, city) in the site's taxonomy (core/taxonomy.h): divelogs.xslt, uddf.xslt,
  MacDive.xslt, DivingLog.xslt, DiveLog.xslt, SuuntoSDM.xslt, jdivelog2subsurface.xslt. Each includes this file with
  <xsl:include href="benthic-geo.xsl"/>, which is found next to it (the proof of concept's override folder, or the one
  folder the apps copy Benthic's and Subsurface's stylesheets to). core/compat/gen/benthic_countries.h holds the same
  list for the database importers (tools/dev/gen-countries.cjs writes it from this file and checks it).

  Taxonomy written (origin 2 = GEOMANUAL, a value the diver typed, which no geocoding lookup replaces):
  - country: category 2 (the canonical English name when it is a known country, else the text as it is);
  - region (state, province): category 3, the first administrative level;
  - city: category 5, the local name;
  - place, one free-text field that can hold a country or a region: category 2 when it is a known country and no
    country was given, else category 3 when no region was given, else category 5 when no city was given.

  The list bc-countries is "|name=Canonical English name|...", names in lower case (the search lower-cases the field
  with translate(), XSLT 1.0). It comes from the country names of core/data/regions.txt (English and French), plus the
  German, Spanish and other names and short forms divers type ("usa", "deutschland", "méxico").
-->
<xsl:stylesheet xmlns:xsl="http://www.w3.org/1999/XSL/Transform" version="1.0">
  <xsl:variable name="bc-upper" select="'ABCDEFGHIJKLMNOPQRSTUVWXYZÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÑÒÓÔÕÖØÙÚÛÜÝ'"/>
  <xsl:variable name="bc-lower" select="'abcdefghijklmnopqrstuvwxyzàáâãäåæçèéêëìíîïñòóôõöøùúûüý'"/>
  <!-- Apostrophes are removed before the search (the list has none), so that "Côte d'Ivoire" is found in any spelling. -->
  <xsl:variable name="bc-quotes">'’</xsl:variable>
  <xsl:variable name="bc-countries" select="'|indonesia=Indonesia|indonésie=Indonesia|malaysia=Malaysia|malaisie=Malaysia|chile=Chile|chili=Chile|bolivia=Bolivia|bolivie=Bolivia|peru=Peru|pérou=Peru|argentina=Argentina|argentine=Argentina|cyprus=Cyprus|chypre=Cyprus|india=India|inde=India|china=China|chine=China|israel=Israel|israël=Israel|palestine=Palestine|lebanon=Lebanon|liban=Lebanon|ethiopia=Ethiopia|éthiopie=Ethiopia|south sudan=South Sudan|soudan du sud=South Sudan|somalia=Somalia|somalie=Somalia|kenya=Kenya|malawi=Malawi|tanzania=Tanzania|tanzanie=Tanzania|syria=Syria|syrie=Syria|france=France|suriname=Suriname|guyana=Guyana|south korea=South Korea|corée du sud=South Korea|north korea=North Korea|corée du nord=North Korea|morocco=Morocco|maroc=Morocco|western sahara=Western Sahara|sahara occidental=Western Sahara|costa rica=Costa Rica|nicaragua=Nicaragua|republic of the congo=Republic of the Congo|république du congo=Republic of the Congo|democratic republic of the congo=Democratic Republic of the Congo|république démocratique du congo=Democratic Republic of the Congo|bhutan=Bhutan|bhoutan=Bhutan|ukraine=Ukraine|belarus=Belarus|biélorussie=Belarus|namibia=Namibia|namibie=Namibia|south africa=South Africa|afrique du sud=South Africa|saint martin=Saint Martin|saint-martin=Saint Martin|sint maarten=Sint Maarten|oman=Oman|uzbekistan=Uzbekistan|ouzbékistan=Uzbekistan|kazakhstan=Kazakhstan|tajikistan=Tajikistan|tadjikistan=Tajikistan|lithuania=Lithuania|lituanie=Lithuania|brazil=Brazil|brésil=Brazil|uruguay=Uruguay|mongolia=Mongolia|mongolie=Mongolia|russia=Russia|russie=Russia|czech republic=Czech Republic|tchéquie=Czech Republic|germany=Germany|allemagne=Germany|estonia=Estonia|estonie=Estonia|latvia=Latvia|lettonie=Latvia|norway=Norway|norvège=Norway|sweden=Sweden|suède=Sweden|finland=Finland|finlande=Finland|vietnam=Vietnam|viêt nam=Vietnam|cambodia=Cambodia|cambodge=Cambodia|luxembourg=Luxembourg|united arab emirates=United Arab Emirates|émirats arabes unis=United Arab Emirates|belgium=Belgium|belgique=Belgium|georgia=Georgia|géorgie=Georgia|north macedonia=North Macedonia|macédoine du nord=North Macedonia|albania=Albania|albanie=Albania|azerbaijan=Azerbaijan|azerbaïdjan=Azerbaijan|kosovo=Kosovo|turkey=Turkey|turquie=Turkey|spain=Spain|espagne=Spain|laos=Laos|kyrgyzstan=Kyrgyzstan|kirghizistan=Kyrgyzstan|armenia=Armenia|arménie=Armenia|denmark=Denmark|danemark=Denmark|libya=Libya|libye=Libya|tunisia=Tunisia|tunisie=Tunisia|romania=Romania|roumanie=Romania|hungary=Hungary|hongrie=Hungary|slovakia=Slovakia|slovaquie=Slovakia|poland=Poland|pologne=Poland|ireland=Ireland|irlande=Ireland|united kingdom=United Kingdom|royaume-uni=United Kingdom|greece=Greece|grèce=Greece|zambia=Zambia|zambie=Zambia|sierra leone=Sierra Leone|guinea=Guinea|guinée=Guinea|liberia=Liberia|central african republic=Central African Republic|république centrafricaine=Central African Republic|sudan=Sudan|soudan=Sudan|djibouti=Djibouti|eritrea=Eritrea|érythrée=Eritrea|austria=Austria|autriche=Austria|iraq=Iraq|irak=Iraq|italy=Italy|italie=Italy|switzerland=Switzerland|suisse=Switzerland|iran=Iran|netherlands=Netherlands|pays-bas=Netherlands|liechtenstein=Liechtenstein|ivory coast=Ivory Coast|côte divoire=Ivory Coast|serbia=Serbia|serbie=Serbia|mali=Mali|senegal=Senegal|sénégal=Senegal|nigeria=Nigeria|benin=Benin|bénin=Benin|angola=Angola|croatia=Croatia|croatie=Croatia|slovenia=Slovenia|slovénie=Slovenia|qatar=Qatar|saudi arabia=Saudi Arabia|arabie saoudite=Saudi Arabia|botswana=Botswana|zimbabwe=Zimbabwe|pakistan=Pakistan|bulgaria=Bulgaria|bulgarie=Bulgaria|thailand=Thailand|thaïlande=Thailand|san marino=San Marino|saint-marin=San Marino|haiti=Haiti|haïti=Haiti|dominican republic=Dominican Republic|république dominicaine=Dominican Republic|chad=Chad|tchad=Chad|kuwait=Kuwait|koweït=Kuwait|el salvador=El Salvador|salvador=El Salvador|guatemala=Guatemala|east timor=East Timor|timor oriental=East Timor|brunei=Brunei|monaco=Monaco|algeria=Algeria|algérie=Algeria|mozambique=Mozambique|eswatini=Eswatini|burundi=Burundi|rwanda=Rwanda|myanmar=Myanmar|birmanie=Myanmar|bangladesh=Bangladesh|andorra=Andorra|andorre=Andorra|afghanistan=Afghanistan|montenegro=Montenegro|monténégro=Montenegro|bosnia and herzegovina=Bosnia and Herzegovina|bosnie-herzégovine=Bosnia and Herzegovina|uganda=Uganda|ouganda=Uganda|cuba=Cuba|honduras=Honduras|ecuador=Ecuador|équateur=Ecuador|colombia=Colombia|colombie=Colombia|paraguay=Paraguay|portugal=Portugal|moldova=Moldova|moldavie=Moldova|turkmenistan=Turkmenistan|turkménistan=Turkmenistan|jordan=Jordan|jordanie=Jordan|nepal=Nepal|népal=Nepal|lesotho=Lesotho|cameroon=Cameroon|cameroun=Cameroon|gabon=Gabon|niger=Niger|burkina faso=Burkina Faso|togo=Togo|ghana=Ghana|guinea-bissau=Guinea-Bissau|guinée-bissau=Guinea-Bissau|gibraltar=Gibraltar|united states=United States|états-unis=United States|canada=Canada|mexico=Mexico|mexique=Mexico|belize=Belize|panama=Panama|venezuela=Venezuela|papua new guinea=Papua New Guinea|papouasie-nouvelle-guinée=Papua New Guinea|egypt=Egypt|égypte=Egypt|yemen=Yemen|yémen=Yemen|mauritania=Mauritania|mauritanie=Mauritania|equatorial guinea=Equatorial Guinea|guinée équatoriale=Equatorial Guinea|the gambia=The Gambia|gambie=The Gambia|hong kong=Hong Kong|vatican city=Vatican City|cité du vatican=Vatican City|turkish republic of northern cyprus=Turkish Republic of Northern Cyprus|chypre du nord=Turkish Republic of Northern Cyprus|antarctica=Antarctica|antarctique=Antarctica|australia=Australia|australie=Australia|greenland=Greenland|groenland=Greenland|fiji=Fiji|fidji=Fiji|new zealand=New Zealand|nouvelle-zélande=New Zealand|new caledonia=New Caledonia|nouvelle-calédonie=New Caledonia|madagascar=Madagascar|philippines=Philippines|sri lanka=Sri Lanka|curaçao=Curaçao|aruba=Aruba|the bahamas=The Bahamas|bahamas=The Bahamas|turks and caicos islands=Turks and Caicos Islands|îles turques-et-caïques=Turks and Caicos Islands|taiwan=Taiwan|taïwan=Taiwan|japan=Japan|japon=Japan|saint pierre and miquelon=Saint Pierre and Miquelon|saint-pierre-et-miquelon=Saint Pierre and Miquelon|iceland=Iceland|islande=Iceland|pitcairn islands=Pitcairn Islands|iles pitcairn=Pitcairn Islands|french polynesia=French Polynesia|polynésie française=French Polynesia|french southern and antarctic lands=French Southern and Antarctic Lands|terres australes et antarctiques françaises=French Southern and Antarctic Lands|seychelles=Seychelles|kiribati=Kiribati|marshall islands=Marshall Islands|îles marshall=Marshall Islands|trinidad and tobago=Trinidad and Tobago|trinité-et-tobago=Trinidad and Tobago|grenada=Grenada|grenade=Grenada|saint vincent and the grenadines=Saint Vincent and the Grenadines|saint-vincent-et-les-grenadines=Saint Vincent and the Grenadines|barbados=Barbados|barbade=Barbados|saint lucia=Saint Lucia|sainte-lucie=Saint Lucia|dominica=Dominica|dominique=Dominica|montserrat=Montserrat|antigua and barbuda=Antigua and Barbuda|antigua-et-barbuda=Antigua and Barbuda|saint kitts and nevis=Saint Kitts and Nevis|saint-christophe-et-niévès=Saint Kitts and Nevis|united states virgin islands=United States Virgin Islands|îles vierges des états-unis=United States Virgin Islands|saint barthélemy=Saint Barthélemy|saint-barthélemy=Saint Barthélemy|puerto rico=Puerto Rico|porto rico=Puerto Rico|anguilla=Anguilla|british virgin islands=British Virgin Islands|îles vierges britanniques=British Virgin Islands|jamaica=Jamaica|jamaïque=Jamaica|cayman islands=Cayman Islands|îles caïmans=Cayman Islands|bermuda=Bermuda|bermudes=Bermuda|heard island and mcdonald islands=Heard Island and McDonald Islands|îles heard-et-macdonald=Heard Island and McDonald Islands|saint helena=Saint Helena|sainte-hélène=Saint Helena|mauritius=Mauritius|maurice=Mauritius|comoros=Comoros|comores=Comoros|são tomé and príncipe=São Tomé and Príncipe|sao tomé-et-principe=São Tomé and Príncipe|cape verde=Cape Verde|cap-vert=Cape Verde|malta=Malta|malte=Malta|jersey=Jersey|guernsey=Guernsey|guernesey=Guernsey|isle of man=Isle of Man|île de man=Isle of Man|åland=Åland|faroe islands=Faroe Islands|îles féroé=Faroe Islands|british indian ocean territory=British Indian Ocean Territory|territoire britannique de locéan indien=British Indian Ocean Territory|singapore=Singapore|singapour=Singapore|norfolk island=Norfolk Island|île norfolk=Norfolk Island|cook islands=Cook Islands|îles cook=Cook Islands|tonga=Tonga|wallis and futuna=Wallis and Futuna|wallis-et-futuna=Wallis and Futuna|samoa=Samoa|solomon islands=Solomon Islands|îles salomon=Solomon Islands|tuvalu=Tuvalu|maldives=Maldives|nauru=Nauru|federated states of micronesia=Federated States of Micronesia|états fédérés de micronésie=Federated States of Micronesia|south georgia and the south sandwich islands=South Georgia and the South Sandwich Islands|géorgie du sud-et-les îles sandwich du sud=South Georgia and the South Sandwich Islands|falkland islands=Falkland Islands|îles malouines=Falkland Islands|vanuatu=Vanuatu|niue=Niue|american samoa=American Samoa|samoa américaines=American Samoa|palau=Palau|palaos=Palau|guam=Guam|northern mariana islands=Northern Mariana Islands|îles mariannes du nord=Northern Mariana Islands|bahrain=Bahrain|bahreïn=Bahrain|clipperton island=Clipperton Island|île clipperton=Clipperton Island|macau=Macau|macao=Macau|usa=United States|us=United States|u.s.a.=United States|u.s.=United States|united states of america=United States|vereinigte staaten=United States|vereinigte staaten von amerika=United States|estados unidos=United States|ee.uu.=United States|ee. uu.=United States|eeuu=United States|états-unis damérique=United States|verenigde staten=United States|stati uniti=United States|uk=United Kingdom|u.k.=United Kingdom|great britain=United Kingdom|grossbritannien=United Kingdom|großbritannien=United Kingdom|vereinigtes königreich=United Kingdom|reino unido=United Kingdom|gran bretaña=United Kingdom|england=United Kingdom|scotland=United Kingdom|wales=United Kingdom|northern ireland=United Kingdom|angleterre=United Kingdom|ecosse=United Kingdom|écosse=United Kingdom|deutschland=Germany|alemania=Germany|duitsland=Germany|germania=Germany|spanien=Spain|españa=Spain|espana=Spain|spanje=Spain|spagna=Spain|frankreich=France|francia=France|frankrijk=France|italien=Italy|italia=Italy|niederlande=Netherlands|holland=Netherlands|países bajos=Netherlands|paises bajos=Netherlands|nederland=Netherlands|the netherlands=Netherlands|schweiz=Switzerland|suiza=Switzerland|svizzera=Switzerland|zwitserland=Switzerland|österreich=Austria|osterreich=Austria|belgien=Belgium|bélgica=Belgium|belgica=Belgium|belgië=Belgium|belgie=Belgium|griechenland=Greece|grecia=Greece|griekenland=Greece|türkei=Turkey|turkei=Turkey|turquía=Turkey|turquia=Turkey|türkiye=Turkey|turkiye=Turkey|kroatien=Croatia|croacia=Croatia|kroatië=Croatia|hrvatska=Croatia|ägypten=Egypt|agypten=Egypt|egipto=Egypt|egypten=Egypt|mexiko=Mexico|méxico=Mexico|messico=Mexico|brasilien=Brazil|brasil=Brazil|brasile=Brazil|argentinien=Argentina|philippinen=Philippines|filipinas=Philippines|the philippines=Philippines|tailandia=Thailand|thailandia=Thailand|indonesien=Indonesia|indonesië=Indonesia|malasia=Malaysia|malediven=Maldives|maldivas=Maldives|australien=Australia|australië=Australia|neuseeland=New Zealand|nueva zelanda=New Zealand|nieuw-zeeland=New Zealand|japón=Japan|giappone=Japan|volksrepublik china=China|republic of china=China|südkorea=South Korea|sudkorea=South Korea|corea del sur=South Korea|korea=South Korea|republic of korea=South Korea|nordkorea=North Korea|corea del norte=North Korea|indien=India|russland=Russia|rusia=Russia|russian federation=Russia|schweden=Sweden|suecia=Sweden|norwegen=Norway|noruega=Norway|dänemark=Denmark|dinamarca=Denmark|finnland=Finland|finlandia=Finland|polen=Poland|polonia=Poland|czechia=Czech Republic|tschechien=Czech Republic|república checa=Czech Republic|republica checa=Czech Republic|česko=Czech Republic|ungarn=Hungary|hungría=Hungary|hungria=Hungary|irland=Ireland|irlanda=Ireland|zypern=Cyprus|chipre=Cyprus|island=Iceland|islandia=Iceland|kanada=Canada|canadá=Canada|jamaika=Jamaica|die bahamas=The Bahamas|dominikanische republik=Dominican Republic|república dominicana=Dominican Republic|republica dominicana=Dominican Republic|panamá=Panama|kolumbien=Colombia|perú=Peru|belice=Belize|haití=Haiti|südafrika=South Africa|sudafrika=South Africa|sudáfrica=South Africa|sudafrica=South Africa|zuid-afrika=South Africa|marokko=Morocco|marruecos=Morocco|tunesien=Tunisia|túnez=Tunisia|tunez=Tunisia|kenia=Kenya|tansania=Tanzania|mosambik=Mozambique|mauricio=Mauritius|seychellen=Seychelles|sudán=Sudan|äthiopien=Ethiopia|etiopía=Ethiopia|jordanien=Jordan|jordania=Jordan|omán=Oman|uae=United Arab Emirates|u.a.e.=United Arab Emirates|vereinigte arabische emirate=United Arab Emirates|emiratos árabes unidos=United Arab Emirates|emiratos arabes unidos=United Arab Emirates|saudi-arabien=Saudi Arabia|arabia saudita=Saudi Arabia|arabia saudí=Saudi Arabia|katar=Qatar|bahrein=Bahrain|baréin=Bahrain|libanon=Lebanon|líbano=Lebanon|irán=Iran|viet nam=Vietnam|kambodscha=Cambodia|camboya=Cambodia|burma=Myanmar|birmania=Myanmar|singapur=Singapore|papua-neuguinea=Papua New Guinea|papúa nueva guinea=Papua New Guinea|papua nueva guinea=Papua New Guinea|fidschi=Fiji|französisch-polynesien=French Polynesia|polinesia francesa=French Polynesia|tahiti=French Polynesia|neukaledonien=New Caledonia|nueva caledonia=New Caledonia|salomonen=Solomon Islands|islas salomón=Solomon Islands|cookinseln=Cook Islands|islas cook=Cook Islands|micronesia=Federated States of Micronesia|mikronesien=Federated States of Micronesia|marshallinseln=Marshall Islands|islas marshall=Marshall Islands|kap verde=Cape Verde|cabo verde=Cape Verde|elfenbeinküste=Ivory Coast|costa de marfil=Ivory Coast|cote divoire=Ivory Coast|dr kongo=Democratic Republic of the Congo|demokratische republik kongo=Democratic Republic of the Congo|república democrática del congo=Democratic Republic of the Congo|kongo=Republic of the Congo|congo=Republic of the Congo|kaimaninseln=Cayman Islands|islas caimán=Cayman Islands|islas caiman=Cayman Islands|britische jungferninseln=British Virgin Islands|islas vírgenes británicas=British Virgin Islands|us virgin islands=United States Virgin Islands|amerikanische jungferninseln=United States Virgin Islands|islas vírgenes de los estados unidos=United States Virgin Islands|turks- und caicosinseln=Turks and Caicos Islands|islas turcas y caicos=Turks and Caicos Islands|curacao=Curaçao|bermudas=Bermuda|trinidad und tobago=Trinidad and Tobago|trinidad y tobago=Trinidad and Tobago|st. lucia=Saint Lucia|st lucia=Saint Lucia|santa lucía=Saint Lucia|st. vincent=Saint Vincent and the Grenadines|st vincent=Saint Vincent and the Grenadines|san vicente y las granadinas=Saint Vincent and the Grenadines|granada=Grenada|antigua und barbuda=Antigua and Barbuda|antigua y barbuda=Antigua and Barbuda|st. kitts und nevis=Saint Kitts and Nevis|san cristóbal y nieves=Saint Kitts and Nevis|st. martin=Saint Martin|san martín=Saint Martin|st. barthélemy=Saint Barthélemy|st. barths=Saint Barthélemy|saint barths=Saint Barthélemy|san bartolomé=Saint Barthélemy|slowenien=Slovenia|eslovenia=Slovenia|albanien=Albania|bosnien und herzegowina=Bosnia and Herzegovina|bosnia y herzegovina=Bosnia and Herzegovina|bosnia=Bosnia and Herzegovina|nordmazedonien=North Macedonia|macedonia=North Macedonia|mazedonien=North Macedonia|macedonia del norte=North Macedonia|bulgarien=Bulgaria|rumänien=Romania|rumania=Romania|rumanía=Romania|serbien=Serbia|estland=Estonia|lettland=Latvia|letonia=Latvia|litauen=Lithuania|lituania=Lithuania|ukraina=Ukraine|luxemburg=Luxembourg|mónaco=Monaco|färöer=Faroe Islands|islas feroe=Faroe Islands|grönland=Greenland|groenlandia=Greenland|falklandinseln=Falkland Islands|islas malvinas=Falkland Islands|malvinas=Falkland Islands|antarktis=Antarctica|antártida=Antarctica|nördliche marianen=Northern Mariana Islands|islas marianas del norte=Northern Mariana Islands|insel man=Isle of Man|isla de man=Isle of Man|'"/>

  <!-- The canonical English name of a country given by one of its names, else nothing. -->
  <xsl:template name="bc-country-name">
    <xsl:param name="value"/>
    <xsl:variable name="lc" select="translate(normalize-space($value), concat($bc-upper, $bc-quotes), $bc-lower)"/>
    <xsl:if test="$lc != '' and not(contains($lc, '|')) and not(contains($lc, '='))">
      <xsl:value-of select="substring-before(substring-after($bc-countries, concat('|', $lc, '=')), '|')"/>
    </xsl:if>
  </xsl:template>

  <xsl:template name="bc-geo-element">
    <xsl:param name="cat"/>
    <xsl:param name="value"/>
    <geo>
      <xsl:attribute name="cat"><xsl:value-of select="$cat"/></xsl:attribute>
      <xsl:attribute name="origin">2</xsl:attribute>
      <xsl:attribute name="value"><xsl:value-of select="$value"/></xsl:attribute>
    </geo>
  </xsl:template>

  <!-- The taxonomy of a site, as <geo> elements. -->
  <xsl:template name="bc-geo">
    <xsl:param name="country"/>
    <xsl:param name="region"/>
    <xsl:param name="city"/>
    <xsl:param name="place"/>
    <xsl:variable name="c" select="normalize-space($country)"/>
    <xsl:variable name="r" select="normalize-space($region)"/>
    <xsl:variable name="t" select="normalize-space($city)"/>
    <xsl:variable name="p" select="normalize-space($place)"/>
    <xsl:variable name="known">
      <xsl:call-template name="bc-country-name">
        <xsl:with-param name="value" select="$p"/>
      </xsl:call-template>
    </xsl:variable>
    <xsl:if test="$c != ''">
      <xsl:variable name="canon">
        <xsl:call-template name="bc-country-name">
          <xsl:with-param name="value" select="$c"/>
        </xsl:call-template>
      </xsl:variable>
      <xsl:call-template name="bc-geo-element">
        <xsl:with-param name="cat" select="2"/>
        <xsl:with-param name="value">
          <xsl:choose>
            <xsl:when test="$canon != ''"><xsl:value-of select="$canon"/></xsl:when>
            <xsl:otherwise><xsl:value-of select="$c"/></xsl:otherwise>
          </xsl:choose>
        </xsl:with-param>
      </xsl:call-template>
    </xsl:if>
    <xsl:if test="$r != ''">
      <xsl:call-template name="bc-geo-element">
        <xsl:with-param name="cat" select="3"/>
        <xsl:with-param name="value" select="$r"/>
      </xsl:call-template>
    </xsl:if>
    <xsl:if test="$t != ''">
      <xsl:call-template name="bc-geo-element">
        <xsl:with-param name="cat" select="5"/>
        <xsl:with-param name="value" select="$t"/>
      </xsl:call-template>
    </xsl:if>
    <xsl:if test="$p != ''">
      <xsl:choose>
        <xsl:when test="$c = '' and $known != ''">
          <xsl:call-template name="bc-geo-element">
            <xsl:with-param name="cat" select="2"/>
            <xsl:with-param name="value" select="$known"/>
          </xsl:call-template>
        </xsl:when>
        <xsl:when test="$r = ''">
          <xsl:call-template name="bc-geo-element">
            <xsl:with-param name="cat" select="3"/>
            <xsl:with-param name="value" select="$p"/>
          </xsl:call-template>
        </xsl:when>
        <xsl:when test="$t = ''">
          <xsl:call-template name="bc-geo-element">
            <xsl:with-param name="cat" select="5"/>
            <xsl:with-param name="value" select="$p"/>
          </xsl:call-template>
        </xsl:when>
      </xsl:choose>
    </xsl:if>
  </xsl:template>

  <!-- A <site> of a <divesites> section: its name, its position when it has one ("latitude longitude"), its taxonomy.
       The free-text place is left out when it is the name itself. -->
  <xsl:template name="bc-site">
    <xsl:param name="uuid"/>
    <xsl:param name="name"/>
    <xsl:param name="gps"/>
    <xsl:param name="country"/>
    <xsl:param name="region"/>
    <xsl:param name="city"/>
    <xsl:param name="place"/>
    <site>
      <xsl:attribute name="uuid"><xsl:value-of select="$uuid"/></xsl:attribute>
      <xsl:attribute name="name"><xsl:value-of select="normalize-space($name)"/></xsl:attribute>
      <xsl:if test="normalize-space($gps) != ''">
        <xsl:attribute name="gps"><xsl:value-of select="normalize-space($gps)"/></xsl:attribute>
      </xsl:if>
      <xsl:call-template name="bc-geo">
        <xsl:with-param name="country" select="$country"/>
        <xsl:with-param name="region" select="$region"/>
        <xsl:with-param name="city" select="$city"/>
        <xsl:with-param name="place">
          <xsl:if test="normalize-space($place) != normalize-space($name)">
            <xsl:value-of select="$place"/>
          </xsl:if>
        </xsl:with-param>
      </xsl:call-template>
    </site>
  </xsl:template>
</xsl:stylesheet>
