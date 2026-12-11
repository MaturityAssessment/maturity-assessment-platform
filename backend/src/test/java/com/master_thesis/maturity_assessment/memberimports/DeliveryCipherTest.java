package com.master_thesis.maturity_assessment.memberimports;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
class DeliveryCipherTest {
    static final String KEYS="{\"v1\":\"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=\"}";
    @Test void authenticatedPayloadIsRandomAndBoundToExactDeliveryIdentity() {
        var cipher=new DeliveryCipher(KEYS,"v1",new ObjectMapper());String encrypted=cipher.encrypt("temporary-secret","id:10:0");
        assertFalse(encrypted.contains("temporary-secret"));assertNotEquals(encrypted,cipher.encrypt("temporary-secret","id:10:0"));
        assertEquals("temporary-secret",cipher.decrypt(encrypted,"v1","id:10:0"));
        assertThrows(IllegalStateException.class,()->cipher.decrypt(encrypted,"v1","id:11:0"));
        assertThrows(com.master_thesis.maturity_assessment.config.CodedResponseStatusException.class,()->new DeliveryCipher("{}","v1",new ObjectMapper()).requireActive());
        assertThrows(com.master_thesis.maturity_assessment.config.CodedResponseStatusException.class,()->new DeliveryCipher("{bad","v1",new ObjectMapper()).requireActive());
    }
}
