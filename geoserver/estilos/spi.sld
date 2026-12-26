<?xml version="1.0" encoding="UTF-8"?>
<StyledLayerDescriptor version="1.0.0" xmlns="http://www.opengis.net/sld"
  xmlns:ogc="http://www.opengis.net/ogc">
  <NamedLayer>
    <Name>spi</Name>
    <UserStyle>
      <Title>Índice de seca SPI-3</Title>
      <FeatureTypeStyle>
        <Rule>
          <RasterSymbolizer>
            <Opacity>0.75</Opacity>
            <ColorMap type="intervals">
              <ColorMapEntry color="#ffffff" quantity="-9000" label="sem dado" opacity="0"/>
              <ColorMapEntry color="#a81f22" quantity="-2.0" label="seca extrema"/>
              <ColorMapEntry color="#dc5a55" quantity="-1.5" label="seca severa"/>
              <ColorMapEntry color="#f0a6a0" quantity="-1.0" label="seca moderada"/>
              <ColorMapEntry color="#efefef" quantity="1.0" label="perto do normal"/>
              <ColorMapEntry color="#9dc8f7" quantity="1.5" label="úmido"/>
              <ColorMapEntry color="#519ced" quantity="2.0" label="muito úmido"/>
              <ColorMapEntry color="#1757ac" quantity="10" label="extremamente úmido"/>
            </ColorMap>
          </RasterSymbolizer>
        </Rule>
      </FeatureTypeStyle>
    </UserStyle>
  </NamedLayer>
</StyledLayerDescriptor>
