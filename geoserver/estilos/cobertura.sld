<?xml version="1.0" encoding="UTF-8"?>
<StyledLayerDescriptor version="1.0.0" xmlns="http://www.opengis.net/sld"
  xmlns:ogc="http://www.opengis.net/ogc">
  <NamedLayer>
    <Name>cobertura</Name>
    <UserStyle>
      <Title>Cobertura do solo (ESA WorldCover 2021)</Title>
      <FeatureTypeStyle>
        <Rule>
          <RasterSymbolizer>
            <Opacity>0.8</Opacity>
            <ColorMap type="values">
              <ColorMapEntry color="#0a7a3d" quantity="10" label="árvores (inclui parte do café)"/>
              <ColorMapEntry color="#7fae5a" quantity="20" label="arbustos"/>
              <ColorMapEntry color="#e3d98a" quantity="30" label="pasto e campo"/>
              <ColorMapEntry color="#f47230" quantity="40" label="lavoura anual"/>
              <ColorMapEntry color="#666666" quantity="50" label="área construída"/>
              <ColorMapEntry color="#c9b8a8" quantity="60" label="solo exposto"/>
              <ColorMapEntry color="#257de0" quantity="80" label="água"/>
              <ColorMapEntry color="#00b894" quantity="90" label="área alagada"/>
            </ColorMap>
          </RasterSymbolizer>
        </Rule>
      </FeatureTypeStyle>
    </UserStyle>
  </NamedLayer>
</StyledLayerDescriptor>
