package com.master_thesis.maturity_assessment.memberimports;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.master_thesis.maturity_assessment.config.CodedResponseStatusException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import javax.crypto.Cipher;
import javax.crypto.spec.*;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.*;

@Component
public class DeliveryCipher {
    private final Map<String,byte[]> keys=new HashMap<>();
    private final String active;
    private final SecureRandom random=new SecureRandom();
    public DeliveryCipher(@Value("${app.member-imports.delivery-keys:{}}") String configured,
                          @Value("${app.member-imports.active-key-id:v1}") String active, ObjectMapper json) {
        this.active=active;
        try {
            Map<String,String> values=json.readValue(configured,new TypeReference<Map<String,String>>(){});
            for(var entry:values.entrySet()) {
                byte[] key=Base64.getDecoder().decode(entry.getValue());
                if(key.length!=32 || !entry.getKey().matches("[A-Za-z0-9_-]{1,64}"))throw new IllegalArgumentException();
                keys.put(entry.getKey(),key);
            }
        }catch(Exception e){keys.clear();} // Fail acceptance with a coded error, without exposing secret configuration.
    }
    public String requireActive(){require(active);return active;}
    private byte[] require(String id) {byte[] key=keys.get(id);if(key==null)throw new CodedResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"IMPORT_DELIVERY_CONFIGURATION","Member setup delivery key is unavailable.");return key;}
    public String encrypt(String plaintext,String context) {
        try {
            byte[] iv=new byte[12];random.nextBytes(iv);Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE,new SecretKeySpec(require(active),"AES"),new GCMParameterSpec(128,iv));cipher.updateAAD(context.getBytes(StandardCharsets.UTF_8));
            return Base64.getEncoder().encodeToString(iv)+"."+Base64.getEncoder().encodeToString(cipher.doFinal(plaintext.getBytes(StandardCharsets.UTF_8)));
        }catch(CodedResponseStatusException e){throw e;}catch(Exception e){throw new IllegalStateException("Setup encryption failed");}
    }
    public String decrypt(String encrypted,String id,String context) {
        byte[] key=require(id);
        try {
            String[] parts=encrypted.split("\\.");Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE,new SecretKeySpec(key,"AES"),new GCMParameterSpec(128,Base64.getDecoder().decode(parts[0])));cipher.updateAAD(context.getBytes(StandardCharsets.UTF_8));
            return new String(cipher.doFinal(Base64.getDecoder().decode(parts[1])),StandardCharsets.UTF_8);
        }catch(Exception e){throw new IllegalStateException("Setup decryption failed");}
    }
}
